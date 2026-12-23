//! Turns one week of the relaunched aoestats dump into the site's current win-rate files, with no
//! database.
//!
//! The headline numbers come from one game build only: the newest build with at least
//! [`MIN_PATCH_TOTAL_MATCHES`] 1v1 matches in the week. Elo brackets use the average rating of the
//! match before the game, so each bracket averages 50% over all civs and A-vs-B mirrors B-vs-A.
//!
//! Older numbers stay: the per-patch history of `civ-meta.json`, the older patches of the cube and
//! the maps that are not in this week's pool all carry over from the previous files.

use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};

use aoestats::{Ladder, WeeklyGame};
use pipeline_core::elo::{elo_bucket, ELO_BUCKETS};
use pipeline_core::slug::slug;

use crate::civ_cube::build_civ_cube;
use crate::civ_meta::{build_doc, CivMetaInputs, MAX_PATCHES, MIN_PATCH_TOTAL_MATCHES};
use crate::error::{ExportError, Result};
use crate::model::{
    CivCubeDimsDoc, CivCubeDoc, CivGameLengthDoc, CivMatchupsCurrentDoc, CivMetaDoc,
    EloWinRateGames, MapCivRow, MapLadder, MapMetaDoc, MapMetaEntry, StatsPeriod,
};
use crate::query::{ByMapRow, ByPatchRow, CivCubeRow, CivMetaRow, PatchAxisRow};
use crate::stats::pct;

/// Minimum appearances of a civ on one map (all ratings) before it is ranked there. At 100 games
/// the 95% range is about ±10 points, so the pages show the range next to the rate.
pub const MIN_MAP_CIV_GAMES: u64 = 100;
/// The same floor inside one elo bracket of one map.
pub const MIN_MAP_BUCKET_GAMES: u64 = 60;
/// Minimum games of a civ pair before `civ-matchups-current.json` lists it.
pub const MIN_PAIR_GAMES: u64 = 50;
/// Minimum games of a civ in one length bracket before `civ-game-length.json` lists it.
pub const MIN_LENGTH_GAMES: u64 = 100;

/// Length brackets in minutes on the game clock: the first minute of each and its name. The first
/// one starts at 5 minutes, as on aoestats: its FAQ counts games of 5 to 180 minutes.
const LENGTH_BRACKETS: [(f64, &str); 6] = [
    (5.0, "5-20"),
    (20.0, "20-30"),
    (30.0, "30-40"),
    (40.0, "40-50"),
    (50.0, "50-60"),
    (60.0, "60+"),
];

const SOURCE: &str = "aoestats.io weekly dump (ranked random map). Elo brackets use the average \
                      rating of the match.";

#[derive(Debug, Default, Clone, Copy)]
struct Tally {
    games: u64,
    wins: u64,
}

impl Tally {
    fn add(&mut self, won: bool) {
        self.games += 1;
        self.wins += u64::from(won);
    }

    fn win_rate(self) -> f64 {
        pct(self.wins as f64 / self.games as f64)
    }
}

/// The site files that the week changes.
pub struct WeeklyDocs {
    pub civ_meta: CivMetaDoc,
    pub map_meta: MapMetaDoc,
    pub cube: CivCubeDoc,
    pub cube_dims: CivCubeDimsDoc,
    pub pairs: CivMatchupsCurrentDoc,
    pub lengths: CivGameLengthDoc,
}

/// The files of the previous run, which supply the history.
pub struct PreviousDocs {
    pub civ_meta: CivMetaDoc,
    pub map_meta: MapMetaDoc,
    pub cube: CivCubeDoc,
}

pub fn build_weekly_docs(games: &[WeeklyGame], previous: PreviousDocs) -> Result<WeeklyDocs> {
    let build = headline_build(games)?;
    let games: Vec<&WeeklyGame> = games.iter().filter(|g| g.build == build).collect();
    let period = period_of(&games, build)?;

    let civ_meta = merge_civ_meta(
        build_doc(civ_meta_inputs(&games, &period)),
        &previous.civ_meta,
        &period,
    );
    let (cube, cube_dims) = merge_cube(&games, &previous.cube, &civ_meta, &period);
    let map_meta = merge_map_meta(&games, previous.map_meta, &civ_meta.generated, &period);
    let lengths = build_lengths(&games, &civ_meta.generated, period.clone());
    let pairs = build_pairs(&games, &civ_meta.generated, period);
    Ok(WeeklyDocs {
        civ_meta,
        map_meta,
        cube,
        cube_dims,
        pairs,
        lengths,
    })
}

fn headline_build(games: &[WeeklyGame]) -> Result<i32> {
    let mut matches: BTreeMap<i32, i64> = BTreeMap::new();
    for game in games.iter().filter(|g| g.ladder == Ladder::OneVsOne) {
        *matches.entry(game.build).or_default() += 1;
    }
    matches
        .into_iter()
        .rev()
        .find(|&(_, count)| count >= MIN_PATCH_TOTAL_MATCHES)
        .map(|(build, _)| build)
        .ok_or(ExportError::NoUsableBuild {
            min_matches: MIN_PATCH_TOTAL_MATCHES,
        })
}

fn period_of(games: &[&WeeklyGame], build: i32) -> Result<StatsPeriod> {
    let days = || games.iter().map(|g| g.started.date_naive());
    match (days().min(), days().max()) {
        (Some(from), Some(to)) => Ok(StatsPeriod {
            patch: build.to_string(),
            from: from.to_string(),
            to: to.to_string(),
        }),
        _ => Err(ExportError::NoUsableBuild {
            min_matches: MIN_PATCH_TOTAL_MATCHES,
        }),
    }
}

fn match_bucket(game: &WeeklyGame) -> &'static str {
    // A half point from the mean of two ratings belongs to the lower bracket.
    elo_bucket(game.avg_elo.floor() as i32)
}

fn civ_meta_inputs(games: &[&WeeklyGame], period: &StatsPeriod) -> CivMetaInputs {
    let mut by_bucket: BTreeMap<(&str, &str, &str), Tally> = BTreeMap::new();
    let mut by_map: BTreeMap<(&str, &str, String), Tally> = BTreeMap::new();
    let mut appearances: HashMap<&str, i64> = HashMap::new();
    let mut matches_1v1 = 0;
    for game in games {
        let ladder = game.ladder.as_str();
        matches_1v1 += i64::from(game.ladder == Ladder::OneVsOne);
        for player in &game.players {
            *appearances.entry(ladder).or_default() += 1;
            for bucket in ["all", match_bucket(game)] {
                by_bucket
                    .entry((&player.civ, ladder, bucket))
                    .or_default()
                    .add(player.won);
            }
            by_map
                .entry((&player.civ, ladder, slug(&game.map)))
                .or_default()
                .add(player.won);
        }
    }

    CivMetaInputs {
        civ_slugs: games
            .iter()
            .flat_map(|g| &g.players)
            .map(|p| p.civ.clone())
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect(),
        by_patch: by_bucket
            .iter()
            .filter(|((_, _, bucket), _)| *bucket == "all")
            .map(|(&(civ, ladder, _), tally)| ByPatchRow {
                civ_slug: civ.to_owned(),
                ladder: ladder.to_owned(),
                build: period.patch.clone(),
                games: tally.games as i64,
                winrate: tally.win_rate(),
            })
            .collect(),
        overall_and_elo: by_bucket
            .iter()
            .map(|(&(civ, ladder, bucket), tally)| CivMetaRow {
                civ_slug: civ.to_owned(),
                ladder: ladder.to_owned(),
                elo_bucket: bucket.to_owned(),
                games: tally.games as i64,
                wins: tally.wins as i64,
                winrate: tally.win_rate(),
                ladder_total_games: appearances[ladder],
            })
            .collect(),
        by_map: by_map
            .into_iter()
            .map(|((civ, ladder, map_slug), tally)| ByMapRow {
                civ_slug: civ.to_owned(),
                ladder: ladder.to_owned(),
                map_slug,
                games: tally.games as i64,
                winrate: tally.win_rate(),
            })
            .collect(),
        patch_axis: vec![PatchAxisRow {
            build: period.patch.clone(),
            matches: matches_1v1,
        }],
        source_date: Some(period.to.chars().take("YYYY-MM".len()).collect()),
        openings: Vec::new(),
        ageup: Vec::new(),
    }
}

fn merge_civ_meta(
    mut current: CivMetaDoc,
    previous: &CivMetaDoc,
    period: &StatsPeriod,
) -> CivMetaDoc {
    current.source = SOURCE.to_owned();
    current.patch_source =
        "This week's build, then the per-build history of the match archive.".to_owned();
    current.period = Some(period.clone());

    current.patches.extend(
        previous
            .patches
            .iter()
            .filter(|p| p.patch != period.patch)
            .cloned(),
    );
    current.patches.truncate(MAX_PATCHES);
    let kept: HashSet<&str> = current.patches.iter().map(|p| p.patch.as_str()).collect();

    for (civ, entry) in &mut current.civs {
        let Some(old) = previous.civs.get(civ) else {
            continue;
        };
        for (now, before) in [
            (&mut entry.ladder_1v1, &old.ladder_1v1),
            (&mut entry.team, &old.team),
        ] {
            let (Some(now), Some(before)) = (now, before) else {
                continue;
            };
            now.by_patch.extend(
                before
                    .by_patch
                    .iter()
                    .filter(|(build, _)| **build != period.patch && kept.contains(build.as_str()))
                    .map(|(build, stats)| (build.clone(), stats.clone())),
            );
        }
    }
    current
}

fn merge_cube(
    games: &[&WeeklyGame],
    previous: &CivCubeDoc,
    civ_meta: &CivMetaDoc,
    period: &StatsPeriod,
) -> (CivCubeDoc, CivCubeDimsDoc) {
    let mut cells: BTreeMap<(&str, &str, String), Tally> = BTreeMap::new();
    for game in games.iter().filter(|g| g.ladder == Ladder::OneVsOne) {
        for player in &game.players {
            cells
                .entry((&player.civ, match_bucket(game), slug(&game.map)))
                .or_default()
                .add(player.won);
        }
    }
    let mut rows: Vec<CivCubeRow> = cells
        .into_iter()
        .map(|((civ, bucket, map_slug), tally)| CivCubeRow {
            civ_slug: civ.to_owned(),
            elo_bucket: bucket.to_owned(),
            map_slug,
            build: period.patch.clone(),
            games: tally.games as i64,
            wins: tally.wins as i64,
        })
        .collect();
    rows.extend(
        previous
            .rows
            .iter()
            .map(|&(civ, elo, map, month, games, wins)| CivCubeRow {
                civ_slug: previous.civs[civ as usize].clone(),
                elo_bucket: previous.elos[elo as usize].clone(),
                map_slug: previous.maps[map as usize].clone(),
                build: previous.months[month as usize].patch.clone(),
                games: games as i64,
                wins: wins as i64,
            })
            .filter(|row| row.build != period.patch),
    );
    let (mut doc, dims) = build_civ_cube(&rows, &civ_meta.patches);
    doc.source = SOURCE.to_owned();
    (doc, dims)
}

fn merge_map_meta(
    games: &[&WeeklyGame],
    previous: MapMetaDoc,
    generated: &str,
    period: &StatsPeriod,
) -> MapMetaDoc {
    type Buckets<'a> = BTreeMap<&'static str, BTreeMap<&'a str, Tally>>;
    let mut current: BTreeMap<&str, HashMap<Ladder, Buckets>> = BTreeMap::new();
    for game in games {
        let buckets = current
            .entry(&game.map)
            .or_default()
            .entry(game.ladder)
            .or_default();
        for player in &game.players {
            for bucket in ["all", match_bucket(game)] {
                buckets
                    .entry(bucket)
                    .or_default()
                    .entry(&player.civ)
                    .or_default()
                    .add(player.won);
            }
        }
    }

    let mut maps = previous.maps;
    for (map, ladders) in current {
        let ladder = |ladder| {
            ladders.get(&ladder).map_or((0, None), |buckets| {
                let games = buckets["all"].values().map(|t| t.games).sum();
                (games, rank_civs(buckets))
            })
        };
        let (games_1v1, ladder_1v1) = ladder(Ladder::OneVsOne);
        let (games_team, team) = ladder(Ladder::Team);
        if ladder_1v1.is_none() && team.is_none() {
            continue;
        }
        // The archive spells some maps in two ways (`golden_pit`, `goldenpit`).
        maps.retain(|key, _| slug(key) != slug(map));
        maps.insert(
            map.to_owned(),
            MapMetaEntry {
                period: Some(period.clone()),
                games: crate::model::Appearances {
                    ladder_1v1: games_1v1,
                    team: games_team,
                },
                ladder_1v1,
                team,
            },
        );
    }

    MapMetaDoc {
        source: format!("{SOURCE} Maps with no period keep their archive numbers."),
        generated: generated.to_owned(),
        source_date: period.to.chars().take("YYYY-MM".len()).collect(),
        elo_buckets: std::iter::once("all")
            .chain(ELO_BUCKETS)
            .map(str::to_owned)
            .collect(),
        min_games: BTreeMap::from([
            ("all".to_owned(), MIN_MAP_CIV_GAMES),
            ("bucket".to_owned(), MIN_MAP_BUCKET_GAMES),
        ]),
        maps,
    }
}

/// Ranks the civs of one map and ladder, or `None` when no civ reaches the floor.
fn rank_civs(buckets: &BTreeMap<&'static str, BTreeMap<&str, Tally>>) -> Option<MapLadder> {
    let ranked: MapLadder = buckets
        .iter()
        .filter_map(|(&bucket, civs)| {
            let floor = if bucket == "all" {
                MIN_MAP_CIV_GAMES
            } else {
                MIN_MAP_BUCKET_GAMES
            };
            let mut rows: Vec<MapCivRow> = civs
                .iter()
                .filter(|(_, tally)| tally.games >= floor)
                .map(|(&civ, tally)| MapCivRow {
                    civ: civ.to_owned(),
                    games: tally.games,
                    win_rate: tally.win_rate(),
                })
                .collect();
            rows.sort_by(|a, b| {
                b.win_rate
                    .total_cmp(&a.win_rate)
                    .then_with(|| a.civ.cmp(&b.civ))
            });
            (!rows.is_empty()).then(|| (bucket.to_owned(), rows))
        })
        .collect();
    ranked.contains_key("all").then_some(ranked)
}

fn build_pairs(
    games: &[&WeeklyGame],
    generated: &str,
    period: StatsPeriod,
) -> CivMatchupsCurrentDoc {
    let mut pairs: BTreeMap<&str, BTreeMap<&str, Tally>> = BTreeMap::new();
    for game in games.iter().filter(|g| g.ladder == Ladder::OneVsOne) {
        let [a, b] = game.players.as_slice() else {
            continue;
        };
        if a.civ == b.civ {
            continue;
        }
        for (me, opponent) in [(a, b), (b, a)] {
            pairs
                .entry(&me.civ)
                .or_default()
                .entry(&opponent.civ)
                .or_default()
                .add(me.won);
        }
    }
    CivMatchupsCurrentDoc {
        source: SOURCE.to_owned(),
        generated: generated.to_owned(),
        period,
        min_games: MIN_PAIR_GAMES,
        civs: pairs
            .into_iter()
            .map(|(civ, opponents)| (civ.to_owned(), listed(opponents, MIN_PAIR_GAMES)))
            .collect(),
    }
}

fn length_bracket(duration_s: f64) -> Option<&'static str> {
    LENGTH_BRACKETS
        .iter()
        .rev()
        .find(|&&(from_min, _)| duration_s >= from_min * 60.0)
        .map(|&(_, name)| name)
}

fn build_lengths(games: &[&WeeklyGame], generated: &str, period: StatsPeriod) -> CivGameLengthDoc {
    let mut civs: BTreeMap<&str, BTreeMap<&str, Tally>> = BTreeMap::new();
    for game in games.iter().filter(|g| g.ladder == Ladder::OneVsOne) {
        let Some(bracket) = length_bracket(game.duration_s) else {
            continue;
        };
        for player in &game.players {
            civs.entry(&player.civ)
                .or_default()
                .entry(bracket)
                .or_default()
                .add(player.won);
        }
    }
    CivGameLengthDoc {
        source: SOURCE.to_owned(),
        generated: generated.to_owned(),
        period,
        min_games: MIN_LENGTH_GAMES,
        brackets: LENGTH_BRACKETS
            .iter()
            .map(|&(_, name)| name.to_owned())
            .collect(),
        civs: civs
            .into_iter()
            .map(|(civ, brackets)| (civ.to_owned(), listed(brackets, MIN_LENGTH_GAMES)))
            .collect(),
    }
}

/// The tallies with enough games, as `[winRate, games]`.
fn listed(tallies: BTreeMap<&str, Tally>, min_games: u64) -> BTreeMap<String, EloWinRateGames> {
    tallies
        .into_iter()
        .filter(|(_, tally)| tally.games >= min_games)
        .map(|(name, tally)| (name.to_owned(), (tally.win_rate(), tally.games)))
        .collect()
}

#[cfg(test)]
mod tests {
    use aoestats::WeeklyPlayer;
    use chrono::{TimeZone, Utc};

    use super::*;
    use crate::model::{Appearances, CivCubeMonth, PatchEntry};

    fn game(build: i32, map: &str, avg_elo: f64, players: &[(&str, bool)]) -> WeeklyGame {
        WeeklyGame {
            ladder: if players.len() == 2 {
                Ladder::OneVsOne
            } else {
                Ladder::Team
            },
            map: map.to_owned(),
            build,
            started: Utc.with_ymd_and_hms(2026, 12, 15, 12, 0, 0).unwrap(),
            avg_elo,
            duration_s: 2400.0,
            players: players
                .iter()
                .map(|&(civ, won)| WeeklyPlayer {
                    civ: civ.to_owned(),
                    won,
                })
                .collect(),
        }
    }

    /// 3000 games of build 200 on Four Lakes at an average of 1199.5: Franks win 1800.
    fn week() -> Vec<WeeklyGame> {
        (0..3000)
            .map(|i| {
                let franks_win = i % 5 < 3;
                game(
                    200,
                    "four_lakes",
                    1199.5,
                    &[("franks", franks_win), ("danes", !franks_win)],
                )
            })
            .collect()
    }

    /// The archive before the week: build 90 and build 100, with Four Lakes and Arabia.
    fn previous() -> PreviousDocs {
        let patch = |id: &str| PatchEntry {
            patch: id.to_owned(),
            label: format!("Update {id}"),
            matches: 9000,
        };
        let mut civ_meta = build_doc(CivMetaInputs {
            civ_slugs: vec!["franks".to_owned()],
            overall_and_elo: vec![CivMetaRow {
                civ_slug: "franks".to_owned(),
                ladder: "1v1".to_owned(),
                elo_bucket: "all".to_owned(),
                games: 9000,
                wins: 4500,
                winrate: 50.0,
                ladder_total_games: 18_000,
            }],
            by_patch: vec![ByPatchRow {
                civ_slug: "franks".to_owned(),
                ladder: "1v1".to_owned(),
                build: "100".to_owned(),
                games: 900,
                winrate: 48.0,
            }],
            patch_axis: vec![PatchAxisRow {
                build: "100".to_owned(),
                matches: 9000,
            }],
            ..Default::default()
        });
        civ_meta.patches = vec![patch("100"), patch("90")];
        let archived = || MapMetaEntry {
            period: None,
            games: Appearances {
                ladder_1v1: 500,
                team: 0,
            },
            ladder_1v1: Some(MapLadder::from([(
                "all".to_owned(),
                vec![MapCivRow {
                    civ: "franks".to_owned(),
                    games: 500,
                    win_rate: 44.0,
                }],
            )])),
            team: None,
        };
        PreviousDocs {
            civ_meta,
            map_meta: MapMetaDoc {
                source: String::new(),
                generated: String::new(),
                source_date: String::new(),
                elo_buckets: Vec::new(),
                min_games: BTreeMap::new(),
                maps: BTreeMap::from([
                    ("arabia".to_owned(), archived()),
                    ("fourlakes".to_owned(), archived()),
                ]),
            },
            cube: CivCubeDoc {
                generated: String::new(),
                source: String::new(),
                civs: vec!["franks".to_owned()],
                elos: vec!["<1000".to_owned()],
                maps: vec!["arabia".to_owned()],
                months: vec![CivCubeMonth {
                    patch: "100".to_owned(),
                    label: "Update 100".to_owned(),
                }],
                rows: vec![(0, 0, 0, 0, 40, 10)],
            },
        }
    }

    #[test]
    fn headline_numbers_come_from_the_newest_build_with_enough_matches() {
        let mut games = week();
        games.push(game(
            201,
            "arabia",
            900.0,
            &[("franks", true), ("danes", false)],
        ));
        let docs = build_weekly_docs(&games, previous()).expect("docs");
        assert_eq!(
            docs.civ_meta.period,
            Some(StatsPeriod {
                patch: "200".to_owned(),
                from: "2026-12-15".to_owned(),
                to: "2026-12-15".to_owned(),
            })
        );
        let franks = docs.civ_meta.civs["franks"].ladder_1v1.as_ref().unwrap();
        assert_eq!((franks.games, franks.win_rate), (3000, 60.0));
    }

    #[test]
    fn a_week_without_enough_matches_on_one_build_is_an_error() {
        let result = build_weekly_docs(&week()[..2999], previous());
        assert!(matches!(
            result.err(),
            Some(ExportError::NoUsableBuild { min_matches: 3000 })
        ));
    }

    #[test]
    fn both_players_share_the_bracket_of_the_match_average() {
        let docs = build_weekly_docs(&week(), previous()).expect("docs");
        for (civ, win_rate) in [("franks", 60.0), ("danes", 40.0)] {
            let by_elo = &docs.civ_meta.civs[civ].ladder_1v1.as_ref().unwrap().by_elo;
            assert_eq!(by_elo.keys().collect::<Vec<_>>(), ["1000-1199"]);
            assert_eq!(by_elo["1000-1199"].win_rate, win_rate);
        }
    }

    #[test]
    fn older_builds_stay_in_the_patch_history() {
        let docs = build_weekly_docs(&week(), previous()).expect("docs");
        let ids: Vec<&str> = docs
            .civ_meta
            .patches
            .iter()
            .map(|p| p.patch.as_str())
            .collect();
        assert_eq!(ids, ["200", "100", "90"]);
        let by_patch = &docs.civ_meta.civs["franks"]
            .ladder_1v1
            .as_ref()
            .unwrap()
            .by_patch;
        assert_eq!(by_patch["200"].win_rate, 60.0);
        assert_eq!(by_patch["100"].win_rate, 48.0);
    }

    #[test]
    fn a_map_in_the_pool_replaces_its_archive_entry_and_others_stay() {
        let maps = build_weekly_docs(&week(), previous())
            .expect("docs")
            .map_meta
            .maps;
        assert_eq!(maps.keys().collect::<Vec<_>>(), ["arabia", "four_lakes"]);
        assert_eq!(maps["arabia"].period, None);
        assert_eq!(
            maps["four_lakes"].ladder_1v1.as_ref().unwrap()["all"],
            [
                MapCivRow {
                    civ: "franks".to_owned(),
                    games: 3000,
                    win_rate: 60.0,
                },
                MapCivRow {
                    civ: "danes".to_owned(),
                    games: 3000,
                    win_rate: 40.0,
                },
            ]
        );
    }

    #[test]
    fn a_second_run_on_the_same_week_does_not_count_its_games_twice() {
        let first = build_weekly_docs(&week(), previous()).expect("first run");
        let games_in = |cube: &CivCubeDoc| cube.rows.iter().map(|row| row.4).sum::<u64>();
        assert_eq!(games_in(&first.cube), 6040);
        let second = build_weekly_docs(
            &week(),
            PreviousDocs {
                civ_meta: first.civ_meta,
                map_meta: first.map_meta,
                cube: first.cube,
            },
        )
        .expect("second run");
        assert_eq!(games_in(&second.cube), 6040);
        assert_eq!(second.civ_meta.patches.len(), 3);
    }

    #[test]
    fn pair_rates_mirror_each_other_and_skip_same_civ_games() {
        let mut games = week();
        games.push(game(
            200,
            "arabia",
            900.0,
            &[("franks", true), ("franks", false)],
        ));
        let pairs = build_weekly_docs(&games, previous())
            .expect("docs")
            .pairs
            .civs;
        assert_eq!(
            pairs["franks"],
            BTreeMap::from([("danes".to_owned(), (60.0, 3000))])
        );
        assert_eq!(
            pairs["danes"],
            BTreeMap::from([("franks".to_owned(), (40.0, 3000))])
        );
    }

    #[test]
    fn game_length_brackets_start_at_their_first_minute_and_skip_games_under_5_minutes() {
        let mut games = week();
        for (i, minutes) in [(0, 4.99), (1, 60.0), (2, 90.0)] {
            games[i].duration_s = minutes * 60.0;
        }
        for game in &mut games[3..303] {
            game.duration_s = 29.99 * 60.0;
        }
        let lengths = build_weekly_docs(&games, previous()).expect("docs").lengths;
        assert_eq!(
            lengths.civs["franks"],
            BTreeMap::from([
                ("20-30".to_owned(), (60.0, 300)),
                ("40-50".to_owned(), (59.96, 2697)),
            ]),
            "two games of 60 minutes or more are below the minimum"
        );
    }
}
