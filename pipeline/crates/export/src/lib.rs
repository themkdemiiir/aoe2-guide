//! `export` — the read-side mirror of `ingest`/`aoestats`: query the `pipeline/dbt`-modeled
//! aggregation views and write the AOE2 guide's `src/data/*.json` shapes. Task M5a establishes the
//! pattern with ONE exporter, `civ-meta.json` (see `civ_meta.rs`'s doc for the aggregation and
//! `model.rs`'s doc for the exact shape being reproduced); M5b/c replicate the same
//! dbt-view -> typed-query -> pure-assembly -> serde-write pipeline for the rest.
//!
//! **Deliberate deviation from a Rust-side civ_id -> slug lookup:** the `civ_meta` dbt view
//! already resolves `civ_id` to `slug` via a SQL `JOIN` against the live `civs` dim (the same
//! table `pipeline_core`'s `refdata`-gated lookup would otherwise duplicate from a repo-root JSON
//! file). So this crate takes `pipeline-core` with `default-features = false` — no `refdata`, no
//! `include_str!`'d data files, no extra Docker-build surface — mirroring `aoestats`'s own
//! no-Rust-side-refdata posture (see its `Cargo.toml`/`lib.rs` doc for the identical reasoning).

pub mod benchmark;
pub mod civ_cube;
pub mod civ_meta;
pub mod eco_benchmark;
pub mod error;
pub mod matchups;
pub mod model;
pub mod query;
pub mod shape;
pub mod stats;
pub mod weekly;
pub mod winner_comps;
pub mod winner_refs;

pub use benchmark::build_benchmark;
pub use civ_cube::build_civ_cube;
pub use civ_meta::{build_doc, CivMetaInputs};
pub use eco_benchmark::build_eco_benchmark;
pub use error::{ExportError, Result};
pub use matchups::{
    build_civ_matchups, build_civ_matchups_by_elo, build_civ_matchups_by_map,
    build_civ_matchups_team,
};
pub use model::{
    BenchmarkDoc, CivCubeDimsDoc, CivCubeDoc, CivMatchupsByEloDoc, CivMatchupsByMapDoc,
    CivMatchupsDoc, CivMetaDoc, EcoBenchmarkDoc, WinnerCompsDoc, WinnerRefsDoc,
};
pub use weekly::{build_weekly_docs, PreviousDocs, WeeklyDocs};
pub use winner_comps::build_winner_comps;
pub use winner_refs::build_winner_refs;
