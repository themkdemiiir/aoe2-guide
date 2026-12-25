# Data sources & provenance

This site's **factual data** (unit ages/costs/stats, civ bonuses, icons, meta win rates) is
**derived from primary sources by scripts** — not hand-written. This file records where each
fact comes from. Sources are pinned to a commit SHA; refresh = bump the SHA in a deliberate PR.

## Upstream sources

| Source | License | Used for | Fetched by |
|---|---|---|---|
| [SiegeEngineers/aoe2techtree](https://github.com/SiegeEngineers/aoe2techtree) `@ e56728e76b7d08301fba7b18d5f16bc8554c109a` | MIT (code) · MS Game Content Usage Rules (assets) | `data/data.json` → unit stats (cost, HP, attack, attack-bonus classes, armour), per-civ tech trees; `img/` → all icons; tree JSON `picture_index` → icon map | `sync:game-data`, `assets:sync`, `icons:map` |
| [aalises/age-of-empires-II-api](https://github.com/aalises/age-of-empires-II-api) `@ 3ec582f` | BSD-3-Clause | `data/units.csv` → **unit Age** (Dark/Feudal/Castle/Imperial), training building, cost, attack/armour bonus; `civilizations.csv` | `sync:game-data` |
| [aoestats.io](https://aoestats.io) | attribution | civ **win rate / play rate / tier** snapshot, ingested via the VM data pipeline (`pipeline/` — Rust + Dagster + PostgreSQL) | `pipeline/` (dbt `civ_meta`/`matchups`/`benchmark` views + `export` crate) |

## Move the aoe2techtree pin

```bash
pnpm data:slice <full commit SHA>   # moves the pin and re-cuts reference-data/aoe2techtree-*
pnpm assets:sync
pnpm build:refdata
```

Then bump `PATCH` in `pipeline/crates/refdata/src/unit_stats.rs` to the game build, add the build to
`src/data/patch-index.json`, and run the refdata tests. A new civ or unit needs a row in the
hand-curated tables (`civ_region.rs`, `canonical_units.rs`, `unit-lines.tsv`, `unit-lines.json`).

## Weekly game-update job

`.github/workflows/game-update.yml` runs each Monday. You can also start it by hand.
It compares the pin with the newest upstream commit.
When the game data changes, it opens a pull request on a `game-update/<sha>` branch.
The pull request holds the report of `scripts/report-game-update.mjs`.
A person reviews and merges it. The job does not refresh statistics.
The part that runs the packages cannot write to the repository. The last part only opens the pull request.

## Weekly statistics job

`.github/workflows/weekly-stats.yml` runs each Sunday. You can also start it by hand.
It downloads the two aoestats.io files of the last full week and writes the site data.
Then it runs the checks of CI and opens a pull request on a `weekly-stats/<date>` branch.
A person reviews and merges it. The merge puts the numbers live.

The job uses the standard machines of GitHub, which cost nothing for a public repository.
Its first part runs the packages and cannot write to the repository. The second part only opens the pull request.

The author of aoestats.io allows this job. It takes two files, once a week, and the site gives credit.
Never download more files or run it more often without a new permission.

The run fails when a file is missing, a check fails or a new civilization has no page yet.
GitHub then sends a mail to the owner of the job.

## Refresh the statistics by hand

1. Open `https://aoestats.io/backups/` in a browser.
2. Download `matches.parquet` and `players.parquet` of one week into one directory.
3. Run `pnpm stats:weekly <directory>`. This step needs Rust.
4. Run `node scripts/build-matchup-data.mjs`.
5. Run `pnpm validate:stats`, `pnpm build:llms` and `pnpm content:dates --write`.
6. Read `git diff --stat`, then commit.

Step 3 writes these files:

- `src/data/civ-meta.json`
- `src/data/map-meta.json`
- `src/data/civ-game-length.json`
- `src/data/civ-cube-dims.json`
- `src/data/civ-matchups-current.json`
- `public/civ-cube.json`

`civ-matchups-current.json` holds the head-to-head win rates of one week, on one game build.
Each value is `civs.<a>.<b> = [win rate of a, games]`.
It lists a pair only from `minGames` games. The source is the weekly aoestats.io files.

`civ-game-length.json` holds the 1v1 win rate of each civilization by the length of the game in minutes.
Each value is `civs.<civ>.<bracket> = [win rate, games]`. The source is the `duration` column of the weekly files.

`civ-tech-tree.json` lists the units and techs that each civilization can build.
The source is the tree files of aoe2techtree at the pinned commit. `pnpm data:slice` writes it.
It lists only the entries that two or more civilizations share.

`techs.json` holds the cost, research time, effect and civs of each technology.
The source is the same commit of aoe2techtree, and `pnpm data:slice` writes it.

## Pictures

- `public/images/game/` holds art of the game: map pictures, minimaps, unit portraits, civilization drawings and the parchment.
  `node scripts/import-game-art.mjs <game folder>` copies it from an installed game. The Game Content Usage Rules of Microsoft apply.
- `public/images/paintings/` holds the header paintings. They are AI pictures (GPT Image 2.6), and each file says so in its metadata.
  `node scripts/import-paintings.mjs <folder with PNG files>` writes AVIF in three widths and one WebP for old browsers.

## Generated data files (do not edit by hand)

| File | Generated by | Derived from |
|---|---|---|
| `src/data/game-facts.json` | `pnpm build:refdata` | aalises `units.csv` + hand-audited `STAT_CORRECTIONS` overrides — per-unit `age`, `building`, `cost`, `attackBonus` |
| `src/data/unit-stats.json` | `pnpm build:refdata` | aoe2techtree `data.json` + aalises `units.csv` + `STAT_CORRECTIONS` |
| `src/data/civilizations.json` | `pnpm build:civilizations` | aoe2techtree `data.json` + aalises CSV |
| `src/data/civ-meta.json` | `pipeline/` (Rust `export` crate, dbt `civ_meta` view) | aoestats.io (win rate / play rate / tier) |
| `src/data/icon-map.json` | `pnpm icons:map` | aoe2techtree tree JSON `picture_index` |
| `public/images/aoe2/**` | `pnpm assets:sync` | aoe2techtree `img/` at the pinned SHA |

## Verification

`pnpm verify:facts` (script: `scripts/verify-build-facts.mjs`) checks every build order's unit
icons against `game-facts.json`: **no build may reference a unit whose real Age is later than the
build's `targetAge`** (e.g. a Castle-Age Cavalry Archer or Light Cavalry in a Feudal build). This is
the objective "unit produced before it exists" class and is the authoritative gate for that error.

## Build orders & per-civ strategy — the source guide's guides (synthesized, cited)

Build-order data (villager counts, timings, recommended civs) and the per-civ "How to play"
sections (openings, late-game compositions, deathball compositions) are derived from
**[a pro player's build guide](https://www.the source guide)**'s December 2025 Strategy Guide and his "ideal
strategy / composition for every civ" videos.

- These are **facts/methods** (not copyrightable) re-expressed in **our own synthesized prose** —
  no verbatim text from the source guide's guide or video transcripts is published.
- the source guide's source material (the PDF + transcripts) is kept **local-only and gitignored**
  (`guide-sources/reference/hera-*`) — never committed or redistributed; we cite a pro player's build guide and link his channels.
- Builds carry `source.author: "a pro player's build guide"` + the Patreon link.

Five builds have no section in that guide. `fc-knights-pocket`, `fire-galleys-and-archers`, `galley-rush` and
`men-at-arms-towers` follow public pages of aoecompanion.com (2020 to 2021). `30pop-fast-imp-generic` follows a transcript.

Seven builds came in on 2026-12-23. Each one has two or more sources that agree on the Dark Age and on the plan.
The steps are facts in our own words. A time without a listed source is arithmetic: 25 s for each villager, 25 s for Loom,
130 s for Feudal Age.

| Build | Sources (`BOG` = buildorderguide.com/builds/, `IDLE` = idletc.com/build/) |
|---|---|
| `scouts-into-knights` | BOG `52IbUYKZOhPRwcQ3qUJC` (split and times), BOG `3`, IDLE `capoch-franks-19-pop-scouts-opening` |
| `2range-archers-crossbows` | BOG `4` (split and times), IDLE `capoch-fast-archer-opening`, IDLE `archer-rush-crossbow` |
| `champi-rush` | BOG `sAEOIuVofq00Htmq8d2v` (split), BOG `oA9xmEKWiNPihlcoXnWK`. The Feudal time is arithmetic |
| `portuguese-arena-castle-drop` | BOG `293hM38cWSHqhUvJZKP7` (split and times), BOG `waVxaGiR75R97DexFlQN` |
| `aztec-monk-siege-arena` | BOG `29` (split and times), IDLE `capoch-aztec-siege-monk-push-arena` |
| `varangian-scouts-bloodlines` | BOG `fu0YV2WcPohvmRYBbNqv` (split), IDLE `hera-varangians-19-pop-bloodlines-scouts`. The Feudal time is arithmetic |
| `saxons-archers-tower` | IDLE `hera-saxons-archers-tower` (steps and Castle click), BOG `PcnX60VqCozYgHsvn3nk`. The Feudal time is arithmetic |

## What is NOT source-verified (and must be treated as editorial)

- **Strategy prose tone** (matchup framing, "best/strongest" wording) remains opinion, synthesized
  from the source guide's guidance — read it as a strong recommendation, not gospel.
- **Counter / "strong vs / weak vs" claims.** Informed by the r/aoe2 wiki and Spirit of the Law
  (see `guide-sources/reference/unit-counters-SOURCE.md`) and cross-referenced with the attack-bonus data, but
  counters also depend on armour, speed and micro — they are not reducible to a single data field,
  so they remain editorial and are reviewed by hand.
- **Strategy prose** (matchup framing, civ recommendations, "best/strongest" wording) is opinion.

## Attribution

Age of Empires II © Microsoft Corporation. This site was created under Microsoft's
"Game Content Usage Rules" using assets from Age of Empires II and is not endorsed by or
affiliated with Microsoft. Icons: SiegeEngineers/aoe2techtree (MIT code + MS Game Content Usage Rules).
