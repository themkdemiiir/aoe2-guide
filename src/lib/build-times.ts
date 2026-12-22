// The clock of a build order. The source guides name the time of a Feudal click by its landing: 18
// villagers without a pause land at 8:50. A player needs the time of the click.
// Seconds from data/data.json of aoe2techtree (unit 83, technologies 22 and 101).
const VILLAGER = 25;
const LOOM = 25;
const FEUDAL_AGE = 130;
const FIRST_VILLAGERS = 3;

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** The click time of Feudal Age when `time` is its landing with this many villagers, else null. */
export function feudalClick(villagers: number, time: string): string | null {
  const click = (villagers - FIRST_VILLAGERS) * VILLAGER + LOOM;
  return clock(click + FEUDAL_AGE) === time ? clock(click) : null;
}
