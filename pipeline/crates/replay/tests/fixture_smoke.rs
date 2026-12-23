//! Regression tests against real `.aoe2record` files. The committed fixture is a trimmed copy with
//! no player names (see `fixtures/README.md`). No full replay is committed to this repo (replay
//! files are large binary data with unclear redistribution rights), so the other tests are ignored
//! by default, same convention as the OLD crate's `analyze::walk::tests::walks_a_real_replay`.
//!
//! They run only on demand: `TEST_REPLAY=/path/to.aoe2record cargo test -p replay -- --ignored`
//!
//! See `.superpowers/sdd/task-4b-replay-report.md` for the full row-by-row parity diff run
//! against the OLD `replay-rs` extractor on a real fixture — this test is a lighter-weight,
//! repeatable regression check, not the parity gate itself (which needs the OLD crate's private
//! `extract` module and so can't be expressed as a `cargo test` in this crate).

use bytes::Bytes;
use pipeline_core::civs::load_game_civs;
use pipeline_core::MatchId;

#[test]
fn reads_civs_map_and_winner_from_a_build_188329_replay() {
    let replay = include_bytes!("fixtures/build-188329-1v1.aoe2record");
    let mut parsed = replay::parse(MatchId(1), Bytes::from_static(replay)).unwrap();
    parsed.players.sort_by_key(|p| p.player_number);

    assert_eq!(parsed.build, Some(188_329));
    assert_eq!(parsed.map_id, Some(9)); // Arabia in reference-data/maps.tsv
    let civs = load_game_civs().unwrap();
    let players: Vec<(i16, &str, Option<bool>)> = parsed
        .players
        .iter()
        .map(|p| (p.player_number, civs.slug(p.civ_id).unwrap(), p.won))
        .collect();
    assert_eq!(
        players,
        [
            (1, "byzantines", Some(true)),
            (2, "ethiopians", Some(false)),
        ]
    );
}

#[test]
#[ignore = "set TEST_REPLAY=/path/to.aoe2record to run"]
fn parses_a_real_replay_without_error() {
    let path = std::env::var("TEST_REPLAY").expect("set TEST_REPLAY=/path/to.aoe2record");
    let bytes = Bytes::from(std::fs::read(&path).expect("TEST_REPLAY must be readable"));

    let parsed = replay::parse(MatchId(1), bytes).expect("a real replay must parse");

    assert!(!parsed.players.is_empty());
    assert!(parsed.duration_ms > 0);
    assert!(parsed.build.is_some());
    assert!(parsed.map_id.is_some());
    eprintln!(
        "match_id={} players={} events={} ages={}",
        parsed.match_id,
        parsed.players.len(),
        parsed.events.len(),
        parsed.ages.len()
    );
}

/// Opportunistic sanity check for `replay::derive`: parse a real replay and print each player's
/// derived opening + age-up-COMPLETION timings (Phase A, task-enrichA) + top trained units
/// (Phase B, task-enrichB), so a human can eyeball that they're plausible (feudal ~ minutes, not
/// raw ms/click; a villager-heavy top-unit list, not empty). Same `TEST_REPLAY` convention as
/// [`parses_a_real_replay_without_error`] above — no fixture is committed to this repo.
#[test]
#[ignore = "set TEST_REPLAY=/path/to.aoe2record to run"]
fn derives_plausible_opening_age_timings_and_units_from_a_real_replay() {
    let path = std::env::var("TEST_REPLAY").expect("set TEST_REPLAY=/path/to.aoe2record");
    let bytes = Bytes::from(std::fs::read(&path).expect("TEST_REPLAY must be readable"));

    let parsed = replay::parse(MatchId(1), bytes).expect("a real replay must parse");
    let summaries = replay::derive(&parsed).expect("a real replay must derive cleanly");

    assert_eq!(
        summaries.len(),
        parsed.players.len(),
        "one derived summary per real player"
    );
    for s in &summaries {
        eprintln!(
            "profile_id={} opening={:?} feudal_t={:?} castle_t={:?} imperial_t={:?}",
            s.profile_id, s.opening, s.feudal_t, s.castle_t, s.imperial_t
        );
        // Sanity, not a strict assertion: a real ranked game's Feudal completion (when reached)
        // is on the order of minutes (say 3-40 min), never raw click ms or a sub-second value —
        // catches an accidental click/ms-vs-completion-seconds regression at a glance.
        if let Some(feudal_t) = s.feudal_t {
            assert!(
                (60.0..=2_400.0).contains(&feudal_t),
                "feudal_t={feudal_t} looks implausible as completion SECONDS \
                 (expected roughly 60-2400s)"
            );
        }

        // Phase B: top-5 trained units by `trained` count, for a human to eyeball.
        let mut by_trained = s.units.clone();
        by_trained.sort_by_key(|&(_, trained)| std::cmp::Reverse(trained));
        eprintln!(
            "  top units: {:?}",
            by_trained
                .iter()
                .take(5)
                .map(|(unit_id, trained)| format!("{unit_id}x{trained}"))
                .collect::<Vec<_>>()
        );

        // Phase D (task-enrichD): watched-eco-tech first-research CLICK times (ms), already
        // tech_id-ordered by `player_techs` — a human eyeball check that these look like CLICK
        // ms (typically sub-minute to a few minutes for Loom/eco techs), not a fabricated value.
        eprintln!(
            "  watched techs (tech_id -> click_ms): {:?}",
            s.techs
                .iter()
                .map(|(tech_id, t_ms)| format!("{tech_id}={t_ms}"))
                .collect::<Vec<_>>()
        );
    }
}
