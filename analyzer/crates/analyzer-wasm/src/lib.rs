//! In-browser replay analysis: raw `.aoe2record` bytes in, the full coaching
//! `Report` (schema_version 1, same contract as `replay-rs analyze --json`) out
//! as a JSON string. All benchmark/cost/map/civ data is include_str!-baked into
//! analyzer, so this needs no network and no filesystem.
//!
//! Build (from this directory; output is committed so CF Pages needs no Rust):
//!   pnpm build:wasm

use aoe2rec::header::SaveVersion;
use wasm_bindgen::prelude::*;

#[wasm_bindgen(start)]
fn start() {
    console_error_panic_hook::set_once();
}

/// Parse + analyze a replay. `you` picks the report perspective:
/// pass a profile_id as a string, or an empty string for the recording player.
/// Errors (unparseable file, unknown profile) surface as JS exceptions.
#[wasm_bindgen]
pub fn analyze_replay(data: &[u8], you: &str) -> Result<String, JsError> {
    let game = aoe2rec::Savegame::from_bytes(bytes::Bytes::copy_from_slice(data))
        .map_err(|e| JsError::new(&parse_error_message(data, e.as_ref())))?;
    let sel = if you.trim().is_empty() {
        analyzer::analyze::YouSel::Auto
    } else {
        let id: i64 = you
            .trim()
            .parse()
            .map_err(|_| JsError::new("profile id must be a number"))?;
        analyzer::analyze::YouSel::ProfileId(id)
    };
    let report = analyzer::analyze::analyze(&game, &sel)
        .map_err(|e| JsError::new(&format!("{e}")))?;
    serde_json::to_string(&report).map_err(|e| JsError::new(&format!("serialize failed: {e}")))
}

/// Tells a replay from an unknown game version apart from a file that is no replay.
fn parse_error_message(data: &[u8], cause: &dyn std::error::Error) -> String {
    match SaveVersion::from_bytes(data) {
        Ok(v) => format!(
            "this replay comes from game build {} (save format {}.{}), and the analyzer cannot read it: {cause}",
            v.build, v.major, v.minor
        ),
        Err(_) => format!("this file is not a readable .aoe2record replay: {cause}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const REPLAY: &[u8] = include_bytes!(
        "../../../../pipeline/crates/replay/tests/fixtures/build-188329-1v1.aoe2record"
    );

    fn message_for(data: &[u8]) -> String {
        match aoe2rec::Savegame::from_bytes(bytes::Bytes::copy_from_slice(data)) {
            Ok(_) => panic!("the parser must refuse this file"),
            Err(e) => parse_error_message(data, e.as_ref()),
        }
    }

    /// A header with the known version fields and then bytes that fit no known format, in one
    /// stored (uncompressed) deflate block.
    fn replay_from_a_future_build() -> Vec<u8> {
        let mut header = b"VER 9.4\0".to_vec();
        header.extend((-1.0f32).to_le_bytes());
        header.extend(0u16.to_le_bytes()); // save format, minor
        header.extend(99u16.to_le_bytes()); // save format, major
        header.extend(999_999u32.to_le_bytes()); // game build
        header.extend([0xFF; 64]);
        let len = u16::try_from(header.len()).unwrap();
        let mut file = (8 + 5 + u32::from(len)).to_le_bytes().to_vec();
        file.extend([0; 4]);
        file.push(1);
        file.extend(len.to_le_bytes());
        file.extend((!len).to_le_bytes());
        file.extend(header);
        file
    }

    #[test]
    fn unknown_header_format_names_the_game_build() {
        let message = message_for(&replay_from_a_future_build());
        assert!(
            message.starts_with(
                "this replay comes from game build 999999 (save format 99.0), and the analyzer cannot read it: "
            ),
            "{message}"
        );
    }

    #[test]
    fn unknown_operation_names_the_game_build() {
        let post_game_record = 78;
        let mut data = REPLAY[..REPLAY.len() - post_game_record].to_vec();
        data.extend(77u32.to_le_bytes()); // no operation has this id
        let message = message_for(&data);
        assert!(
            message.starts_with(
                "this replay comes from game build 188329 (save format 68.9), and the analyzer cannot read it: "
            ),
            "{message}"
        );
        assert!(message.contains("bad magic at 0x78f0a: 77"), "{message}");
    }

    #[test]
    fn file_that_is_no_replay_is_named_as_such() {
        let message = message_for(b"PK\x03\x04 a zip archive, not a replay");
        assert!(
            message.starts_with("this file is not a readable .aoe2record replay: "),
            "{message}"
        );
    }
}
