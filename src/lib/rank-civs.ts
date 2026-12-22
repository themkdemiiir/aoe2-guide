// The win rate of every civ in one slice of public/civ-cube.json. The tier list and the map pages use it.
import type { Cube } from "./cube-query";
import { eloMatcher } from "./cube-query";
import type { Rate } from "./rates";

export interface Slice {
  map?: string;
  /** A bracket ("1650-1799") or an open range ("cum:1650"). Empty is all of them. */
  elo?: string;
  patch?: string;
}

/** Civ slug to rate. A map or patch that the cube does not hold gives no civ at all. */
export function rankCivs(cube: Cube, { map, elo, patch }: Slice): Map<string, Rate> {
  const mapIndex = map ? cube.maps.indexOf(map) : null;
  const patchIndex = patch ? cube.months.findIndex((m) => m.patch === patch) : null;
  const inElo = eloMatcher(cube, elo);
  const sums = new Map<number, [games: number, wins: number]>();
  for (const [civ, eloIndex, rowMap, rowPatch, games, wins] of cube.rows) {
    if (mapIndex !== null && rowMap !== mapIndex) continue;
    if (patchIndex !== null && rowPatch !== patchIndex) continue;
    if (!inElo(eloIndex)) continue;
    const sum = sums.get(civ) ?? [0, 0];
    sums.set(civ, [sum[0] + games, sum[1] + wins]);
  }
  return new Map(
    [...sums].map(([civ, [games, wins]]) => [cube.civs[civ], [(wins / games) * 100, games]]),
  );
}
