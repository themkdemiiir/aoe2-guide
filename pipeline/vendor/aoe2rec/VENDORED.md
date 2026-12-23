# Vendored: `aoe2rec`

**Upstream:** https://github.com/aoe2ct/aoe2rec (Rust workspace member `crates/aoe2rec`), MIT.

**Vendored version:** `0.9.0` (matches this directory's `Cargo.toml` `version` field) — upstream
tag `aoe2rec-v0.9.0`, commit `a6b8125c1206aa3b0646fbe3eae436d368640e49`, released 2026-03-08.
Confirmed via `gh api repos/aoe2ct/aoe2rec/tags` + `.../releases` against the pinned Cargo.toml
version — this file itself was added 2026-07-06, ~4 months after that release with no newer
upstream tag published since (`gh api repos/aoe2ct/aoe2rec --jq .pushed_at` was `2026-03-08` at
verification time) — i.e. the vendored copy is genuinely stale relative to upstream's HEAD, not
just old-looking.

**Why vendored (not a git/crates.io dependency):** committed as plain source so the pipeline
workspace builds fully offline/reproducibly (same reasoning as `assets:sync`'s pinned-SHA convention
for the site's icon set) — see `pipeline/Cargo.toml`'s `exclude = ["vendor/aoe2rec"]` comment and
`replay/Cargo.toml`'s dependency comment. **Do not hand-edit this directory beyond the
patch below** — every field the parser needs is already `pub`; if a fix is needed, vendor a newer
upstream release instead of patching in place (a local patch silently diverges and is invisible to
`git diff` against upstream).

## Local patch on top of 0.9.0 (2026-12-23)

Upstream reads save format 68.9 (game builds 185872 and 188329) from 0.10.1 on. Each release with
that fix also depends on `chrono`, and 0.11.0 adds `flate2` with `zlib-rs`. The analyzer needs
neither, so this copy takes only the format changes:

- `a28bb44` and `851dde6`: the field `unknown_68_9` in `InnerUnknownPlayerStruct`, read from save
  format 68.9 on.
- `c0dc24c`: the action id 141.

This part is not upstream (0.11.0 still panics on an unknown header):

- `header::decompress` returns an error. Before, it called `unwrap()` twice. In the browser a panic
  stops the WASM engine, because `wasm32-unknown-unknown` cannot catch it.
- `read_bytes` and `read_action_length` (`src/lib.rs`) replace a `count` that reserved memory from
  an unchecked length. Asserts guard `n_players`, the map size and `chapter_end`.
- `header::SaveVersion` reads only the version fields, so an error message can name the game build.

Not included: the multi-chapter support of 0.10.0 (restored games). Such a replay returns an error.

**Known risk this pin creates:** a replay of a newer game build than this copy understands returns
`Err`. `pipeline/crates/replay/src/parse.rs::parse_savegame` also catches a panic
(`std::panic::catch_unwind`) and converts it to `Error::Parse`, so a stale pin or an unpatched
re-vendor degrades to "this one replay fails to parse," never a crawler crash. The analyzer has no
such guard, so a re-vendor must keep the "returns an error" part of the patch.

## Before trusting a new AoE2 game build against this pin

1. Diff upstream's `CHANGELOG.md` (https://github.com/aoe2ct/aoe2rec/blob/main/CHANGELOG.md) between
   `aoe2rec-v0.9.0` and the latest tag — look specifically for header-format / build-id / player-count
   changes.
2. If upstream shipped a fix for the new build, re-vendor: replace this directory's contents with
   the new tagged source (`crates/aoe2rec` in the upstream repo), bump the `version` field in
   `Cargo.toml` to match, apply the part of the local patch that is not upstream, and re-run the parity gate (`replay`'s test suite +
   `cargo test -p replay -- --ignored` against a real `.aoe2record` from the new build via
   `TEST_REPLAY=...`).
3. Re-copy the SAME refreshed source into `analyzer/vendor/aoe2rec` too (`pipeline/vendor/aoe2rec`
   and `analyzer/vendor/aoe2rec` are kept byte-identical by convention — see either crate's
   `Cargo.toml` comment).
4. Update the version/commit/date at the top of this file.
