//! The report of a build 188329 replay (save format 68.9). The fixture is described in
//! `pipeline/crates/replay/tests/fixtures/README.md`.

use analyzer::analyze::{analyze, YouSel};
use aoe2rec::Savegame;

const REPLAY: &[u8] = include_bytes!(
    "../../../../pipeline/crates/replay/tests/fixtures/build-188329-1v1.aoe2record"
);

#[test]
fn reports_civs_map_and_winner_of_a_build_188329_replay() {
    let game = Savegame::from_bytes(bytes::Bytes::from_static(REPLAY)).unwrap();
    let report = analyze(&game, &YouSel::Auto).unwrap();

    assert_eq!(report.meta.map_name, "Arabia");
    assert_eq!(report.meta.duration_ms, 1_352_663);
    let players: Vec<(i32, u32, u8, Option<bool>)> = report
        .players
        .iter()
        .map(|p| (p.info.player_number, p.info.civ_id, p.info.team_id, p.info.won))
        .collect();
    // Byzantines beat Ethiopians. Neither player picked a team, so each has a team of their own.
    assert_eq!(players, [(1, 7, 9, Some(true)), (2, 25, 10, Some(false))]);
}
