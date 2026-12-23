//! Reads one week of the relaunched aoestats dump (December 2026 onward) from a directory that
//! holds `matches.parquet` and `players.parquet`.
//!
//! The columns differ from the old archive that [`crate::parquet_read`] reads: there is no
//! `profile_id`, `new_rating`, `opening` or uptime, but each match has an `avg_elo`. Every
//! projected column is required, so a null or a player-count mismatch stops the run.

use std::collections::HashMap;
use std::path::Path;

use arrow::array::{Array, BooleanArray, Float64Array, Int32Array, StringArray};
use chrono::{DateTime, Utc};

use crate::error::{AoestatsError, Result};
use crate::parquet_read::{column, downcast, read_projected_batches, read_started_timestamp};

/// The two ranked random-map ladders. The dump also has Empire Wars and other leaderboards, which
/// the site does not cover.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Ladder {
    OneVsOne,
    Team,
}

impl Ladder {
    fn from_leaderboard(leaderboard: &str) -> Option<Self> {
        match leaderboard {
            "random_map" => Some(Self::OneVsOne),
            "team_random_map" => Some(Self::Team),
            _ => None,
        }
    }

    /// The key that the site's JSON files use.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::OneVsOne => "1v1",
            Self::Team => "team",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WeeklyPlayer {
    pub civ: String,
    pub won: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub struct WeeklyGame {
    pub ladder: Ladder,
    /// The raw aoestats key, such as `four_lakes`.
    pub map: String,
    pub build: i32,
    pub started: DateTime<Utc>,
    /// Mean rating of all players before the match.
    pub avg_elo: f64,
    /// Length on the game clock, not in real time.
    pub duration_s: f64,
    pub players: Vec<WeeklyPlayer>,
}

const MATCH_COLUMNS: &[&str] = &[
    "game_id",
    "leaderboard",
    "map",
    "patch",
    "started_timestamp",
    "avg_elo",
    "duration_seconds",
    "num_players",
];
const PLAYER_COLUMNS: &[&str] = &["game_id", "civ", "winner"];

/// Reads every ranked random-map game of the week in `dir`.
pub fn read_week(dir: &Path) -> Result<Vec<WeeklyGame>> {
    let mut players = read_players_by_game(&dir.join("players.parquet"))?;

    let path = dir.join("matches.parquet");
    let mut games = Vec::new();
    for batch in &read_projected_batches(&path, MATCH_COLUMNS)? {
        let game_id = required::<StringArray>(batch, &path, "game_id")?;
        let leaderboard = required::<StringArray>(batch, &path, "leaderboard")?;
        let map = required::<StringArray>(batch, &path, "map")?;
        let build = required::<Int32Array>(batch, &path, "patch")?;
        let avg_elo = required::<Float64Array>(batch, &path, "avg_elo")?;
        let duration_s = required::<Float64Array>(batch, &path, "duration_seconds")?;
        let num_players = required::<Int32Array>(batch, &path, "num_players")?;
        let started_name = "started_timestamp";
        let started_column = column(batch, &path, started_name)?;
        reject_nulls(started_column.as_ref(), &path, started_name)?;
        let started = read_started_timestamp(started_column, &path, started_name)?;

        for i in 0..batch.num_rows() {
            let Some(ladder) = Ladder::from_leaderboard(leaderboard.value(i)) else {
                continue;
            };
            let id = game_id.value(i);
            let game_players = players.remove(id).unwrap_or_default();
            if usize::try_from(num_players.value(i)) != Ok(game_players.len()) {
                return Err(AoestatsError::PlayerCountMismatch {
                    game_id: id.to_owned(),
                    expected: num_players.value(i),
                    actual: game_players.len(),
                });
            }
            games.push(WeeklyGame {
                ladder,
                map: map.value(i).to_owned(),
                build: build.value(i),
                started: started.value_utc(i, &path, started_name)?,
                avg_elo: avg_elo.value(i),
                duration_s: duration_s.value(i),
                players: game_players,
            });
        }
    }
    Ok(games)
}

fn read_players_by_game(path: &Path) -> Result<HashMap<String, Vec<WeeklyPlayer>>> {
    let mut by_game: HashMap<String, Vec<WeeklyPlayer>> = HashMap::new();
    for batch in &read_projected_batches(path, PLAYER_COLUMNS)? {
        let game_id = required::<StringArray>(batch, path, "game_id")?;
        let civ = required::<StringArray>(batch, path, "civ")?;
        let winner = required::<BooleanArray>(batch, path, "winner")?;
        for i in 0..batch.num_rows() {
            by_game
                .entry(game_id.value(i).to_owned())
                .or_default()
                .push(WeeklyPlayer {
                    civ: pipeline_core::slug::slug(civ.value(i)),
                    won: winner.value(i),
                });
        }
    }
    Ok(by_game)
}

fn required<'a, T: 'static>(
    batch: &'a arrow::array::RecordBatch,
    path: &Path,
    name: &'static str,
) -> Result<&'a T> {
    let array = column(batch, path, name)?;
    reject_nulls(array.as_ref(), path, name)?;
    downcast(array, path, name)
}

fn reject_nulls(array: &dyn Array, path: &Path, name: &'static str) -> Result<()> {
    match (0..array.len()).find(|&row| array.is_null(row)) {
        Some(row) => Err(AoestatsError::UnexpectedNull {
            path: path.to_owned(),
            column: name,
            row,
        }),
        None => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use std::fs::File;
    use std::sync::Arc;

    use arrow::array::{ArrayRef, RecordBatch, TimestampMicrosecondArray};
    use chrono::TimeZone;
    use parquet::arrow::ArrowWriter;

    use super::*;

    fn write(path: &Path, columns: Vec<(&str, ArrayRef)>) {
        let batch = RecordBatch::try_from_iter(columns).expect("build batch");
        let file = File::create(path).expect("create file");
        let mut writer = ArrowWriter::try_new(file, batch.schema(), None).expect("writer");
        writer.write(&batch).expect("write");
        writer.close().expect("close");
    }

    /// One 1v1 on Four Lakes and one Empire Wars game.
    fn write_week(dir: &Path, winners: Vec<Option<bool>>, num_players: i32) {
        write(
            &dir.join("matches.parquet"),
            vec![
                (
                    "game_id",
                    Arc::new(StringArray::from(vec!["1", "2"])) as ArrayRef,
                ),
                (
                    "leaderboard",
                    Arc::new(StringArray::from(vec!["random_map", "empire_wars"])),
                ),
                (
                    "map",
                    Arc::new(StringArray::from(vec!["four_lakes", "arena"])),
                ),
                ("patch", Arc::new(Int32Array::from(vec![188_329, 188_329]))),
                (
                    "started_timestamp",
                    Arc::new(
                        TimestampMicrosecondArray::from(vec![
                            1_797_369_550_000_000,
                            1_797_369_550_000_000,
                        ])
                        .with_timezone("UTC"),
                    ),
                ),
                (
                    "avg_elo",
                    Arc::new(Float64Array::from(vec![1019.0, 1500.0])),
                ),
                (
                    "duration_seconds",
                    Arc::new(Float64Array::from(vec![1538.5, 900.0])),
                ),
                (
                    "num_players",
                    Arc::new(Int32Array::from(vec![num_players, 2])),
                ),
            ],
        );
        write(
            &dir.join("players.parquet"),
            vec![
                (
                    "game_id",
                    Arc::new(StringArray::from(vec!["1", "1"])) as ArrayRef,
                ),
                ("civ", Arc::new(StringArray::from(vec!["franks", "danes"]))),
                ("winner", Arc::new(BooleanArray::from(winners))),
            ],
        );
    }

    #[test]
    fn reads_ranked_random_map_games_and_skips_other_leaderboards() {
        let dir = tempfile::tempdir().expect("tempdir");
        write_week(dir.path(), vec![Some(false), Some(true)], 2);
        assert_eq!(
            read_week(dir.path()).expect("read week"),
            vec![WeeklyGame {
                ladder: Ladder::OneVsOne,
                map: "four_lakes".to_owned(),
                build: 188_329,
                started: Utc.with_ymd_and_hms(2026, 12, 15, 21, 19, 10).unwrap(),
                avg_elo: 1019.0,
                duration_s: 1538.5,
                players: vec![
                    WeeklyPlayer {
                        civ: "franks".to_owned(),
                        won: false,
                    },
                    WeeklyPlayer {
                        civ: "danes".to_owned(),
                        won: true,
                    },
                ],
            }]
        );
    }

    #[test]
    fn stops_on_a_null_winner() {
        let dir = tempfile::tempdir().expect("tempdir");
        write_week(dir.path(), vec![Some(true), None], 2);
        let error = read_week(dir.path()).expect_err("a null winner must stop the run");
        assert!(matches!(
            error,
            AoestatsError::UnexpectedNull {
                column: "winner",
                row: 1,
                ..
            }
        ));
    }

    #[test]
    fn stops_when_a_game_has_too_few_players() {
        let dir = tempfile::tempdir().expect("tempdir");
        write_week(dir.path(), vec![Some(true), Some(false)], 4);
        let error = read_week(dir.path()).expect_err("a missing player must stop the run");
        assert!(matches!(
            error,
            AoestatsError::PlayerCountMismatch {
                expected: 4,
                actual: 2,
                ..
            }
        ));
    }
}
