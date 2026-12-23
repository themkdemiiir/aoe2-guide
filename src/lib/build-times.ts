// The clock of a build order. The source guides give the time of an age-up by its landing: 18
// villagers without a pause land in Feudal Age at 8:50. A player needs the time of the click.
// Seconds from data/data.json of aoe2techtree (technologies 101, 102 and 103).
const RESEARCH_SECONDS = { feudal: 130, castle: 160, imperial: 190 } as const;
/** The Malay research an age 66% faster (src/content/civilizations/malay.yaml). */
const MALAY_SPEED = 1.66;

export type AgeUp = keyof typeof RESEARCH_SECONDS;

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** The time to click an age that lands at `landing` ("8:50"), for a build order of these civs. */
export function ageUpClick(age: AgeUp, landing: string, civs: readonly string[]): string {
  const [minutes, seconds] = landing.split(":").map(Number);
  const onlyMalay = civs.length === 1 && civs[0] === "malay";
  const research = RESEARCH_SECONDS[age] / (onlyMalay ? MALAY_SPEED : 1);
  return clock(Math.round(minutes * 60 + seconds - research));
}
