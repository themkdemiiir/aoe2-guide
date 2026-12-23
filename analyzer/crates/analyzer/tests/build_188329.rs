//! The report of a build 188329 replay (save format 68.9). The fixture is described in
//! `pipeline/crates/replay/tests/fixtures/README.md`.

use analyzer::analyze::{analyze, YouSel};
use aoe2rec::Savegame;

const REPLAY: &[u8] = include_bytes!(
    "../../../../pipeline/crates/replay/tests/fixtures/build-188329-1v1.aoe2record"
);

#[test]
fn reports_civs_and_map_of_a_build_188329_replay() {
    let game = Savegame::from_bytes(bytes::Bytes::from_static(REPLAY)).unwrap();
    let report = analyze(&game, &YouSel::Auto).unwrap();

    assert_eq!(report.meta.map_name, "Arabia");
    assert_eq!(report.meta.duration_ms, 1_352_663);
    let civs: Vec<(i32, u32)> = report
        .players
        .iter()
        .map(|p| (p.info.player_number, p.info.civ_id))
        .collect();
    assert_eq!(civs, [(1, 7), (2, 25)]); // Byzantines, Ethiopians
}
