// Pack every civ pair into public/matchup-data.json, the file that the compare page loads after a
// choice. The three source files hold each pair twice and need 3 MB. This one holds it once, in
// about 100 KB compressed. Runs in `prebuild`.
import { readFileSync, writeFileSync } from "node:fs";

const read = (name) => JSON.parse(readFileSync(`src/data/${name}.json`, "utf8"));
const byElo = read("civ-matchups-by-elo");
const byMap = read("civ-matchups-by-map");
const current = read("civ-matchups-current");

// A pair on one map needs this many games before the page shows a bar for it.
const MIN_MAP_GAMES = 100;
// The most played maps of the archive. Every other map has the sample for a few pairs only.
const MAP_COUNT = 16;

const elos = byElo.eloBuckets.filter((bucket) => bucket !== "all");

const mapGames = new Map();
for (const maps of Object.values(byMap.civs))
  for (const [map, rows] of Object.entries(maps))
    for (const { games } of rows) mapGames.set(map, (mapGames.get(map) ?? 0) + games);
const maps = [...mapGames]
  .sort((a, b) => b[1] - a[1])
  .slice(0, MAP_COUNT)
  .map(([map]) => map);

// First and last month of the games in the archive (PostgreSQL `matches`, read on 2026-12-22).
const ARCHIVE = { from: "2022-08", to: "2026-07" };

// Rates in tenths of a percent, as integers.
const pack = (rate, games) => [Math.round(rate * 10), games];

const pairs = {};
const pairOf = (a, b) => (pairs[`${a}|${b}`] ??= { elo: elos.map(() => 0), map: [] });

for (const [a, opponents] of Object.entries(byElo.civs))
  for (const [b, buckets] of Object.entries(opponents)) {
    if (a >= b) continue;
    const pair = pairOf(a, b);
    for (const [bucket, [rate, games]] of Object.entries(buckets)) {
      if (bucket === "all") pair.all = pack(rate, games);
      else pair.elo[elos.indexOf(bucket)] = pack(rate, games);
    }
  }

for (const [a, civMaps] of Object.entries(byMap.civs))
  for (const [map, rows] of Object.entries(civMaps)) {
    const index = maps.indexOf(map);
    if (index < 0) continue;
    for (const { opp, winRate, games } of rows)
      if (a < opp && games >= MIN_MAP_GAMES)
        pairOf(a, opp).map.push([index, ...pack(winRate, games)]);
  }

for (const [a, opponents] of Object.entries(current.civs))
  for (const [b, [rate, games]] of Object.entries(opponents))
    if (a < b) pairOf(a, b).now = pack(rate, games);

for (const pair of Object.values(pairs)) pair.map.sort((x, y) => y[2] - x[2]);

const out = {
  source: `${byElo.source}. ${current.source}`,
  generated: byElo.generated,
  note: "pairs.<a>|<b>: rate of <a> in tenths of a percent and games. all = archive, elo = archive by bracket, map = [map index, rate, games], now = the period of the current update.",
  archive: ARCHIVE,
  period: current.period,
  elos,
  maps,
  pairs,
};
writeFileSync("public/matchup-data.json", JSON.stringify(out));
console.log(`matchup-data: ${Object.keys(pairs).length} pairs, ${maps.length} maps`);
