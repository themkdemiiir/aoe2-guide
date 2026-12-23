// The opponents of a civ, from the one it beats most to the one it loses to most.
import { pairOf } from "./compare-view";
import { MATCHUPS } from "./matchup-file";
import type { Rate } from "./rates";

export function opponentsOf(slug: string, civs: string[]) {
  const pairs = civs.flatMap((other) => {
    const pair = other === slug ? null : pairOf(MATCHUPS, slug, other);
    return pair ? [{ other, pair }] : [];
  });
  // The archive has far more games for each pair. A civ of the newest expansion has the current period only.
  const source = pairs.some(({ pair }) => pair.all) ? ("all" as const) : ("now" as const);
  const rows = pairs
    .flatMap(({ other, pair }) => (pair[source] ? [{ other, rate: pair[source] as Rate }] : []))
    .sort((a, b) => b.rate[0] - a.rate[0]);
  return { source, rows };
}
