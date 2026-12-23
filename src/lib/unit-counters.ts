// What beats a unit, and what it beats. The checked list in counters.json comes first. For the other
// units, the game's own text names groups, such as "Weak vs. Spearman-line and Monks". This module
// turns a group into the common units of the same age.
import countersData from "@data/counters.json";
import { duel } from "./combat";
import { COMBAT, canDuel, typicalOpponents } from "./unit-data";
import { duelCaveat } from "./unit-versus";

export interface UnitCounters {
  strongVs: string[];
  weakVs: string[];
  note?: { en: string; tr: string };
  /** False when the lists come from the text of the game. */
  checked: boolean;
}

const CHECKED = countersData.units as Record<string, Omit<UnitCounters, "checked">>;
const MAX_LISTED = 4;

/** Common units that take no part in the duel table. */
const SUPPORT: Record<number, string[]> = {
  3: ["monk", "scorpion"],
  4: ["monk", "heavy-scorpion"],
};

const MILITIA = ["militia", "man-at-arms", "long-swordsman", "champion"];
const SPEARS = ["spearman", "pikeman", "halberdier"];
const EAGLES = ["eagle-warrior", "elite-eagle-warrior"];
const KNIGHTS = ["knight", "paladin"];
const SCOUTS = ["scout-cavalry", "light-cavalry", "hussar"];
const CAMELS = ["camel-rider", "heavy-camel-rider"];
const ARCHERS = ["archer", "crossbowman", "arbalester"];
const HORSE_ARCHERS = ["cavalry-archer", "heavy-cavalry-archer"];
const SKIRMISHERS = ["skirmisher", "elite-skirmisher"];
const GUNNERS = ["hand-cannoneer"];
const MANGONELS = ["mangonel", "siege-onager"];
const SCORPIONS = ["scorpion", "heavy-scorpion"];
const FIRE_SHIPS = ["fire-galley", "fire-ship", "fast-fire-ship"];
const GALLEYS = ["galley", "war-galley", "galleon"];
const HULKS = ["hulk", "war-hulk", "carrack"];

/** The groups that the game names. A longer name stands before a shorter one that it holds. */
const GROUPS: [name: string, units: string[]][] = [
  ["Scout Cavalry- and Skirmisher-line", [...SCOUTS, ...SKIRMISHERS]],
  ["Skirmishers", SKIRMISHERS],
  ["Militia-line", MILITIA],
  ["Spearman-line", SPEARS],
  ["Mangonel-line", MANGONELS],
  ["Camel Riders", CAMELS],
  ["Eagle Warriors", EAGLES],
  ["Monastery Units", ["monk"]],
  ["Monks", ["monk"]],
  ["Foot Archers", ARCHERS],
  ["Archery Units", [...ARCHERS, ...HORSE_ARCHERS]],
  ["Ranged Soldiers", [...ARCHERS, ...GUNNERS, ...HORSE_ARCHERS]],
  ["Gunners", GUNNERS],
  ["Mounted Units", [...KNIGHTS, ...SCOUTS, ...CAMELS, ...HORSE_ARCHERS]],
  ["Infantry", [...MILITIA, ...SPEARS, ...EAGLES]],
  ["Cavalry", [...KNIGHTS, ...SCOUTS]],
  ["Siege Weapons", [...MANGONELS, ...SCORPIONS]],
  ["Scorpions", SCORPIONS],
  ["Fire Ships", FIRE_SHIPS],
  ["Fire Galleys", FIRE_SHIPS],
  ["Galley-line", GALLEYS],
  ["Galleys", GALLEYS],
  ["Hulk-line", HULKS],
  ["Warships", [...FIRE_SHIPS, ...GALLEYS, ...HULKS]],
];
/** Nobody trains a ram to fight units. */
const RAMS = new Set(["battering-ram", "siege-ram"]);
const MELEE_GROUP = /units at close range|melee units/;
const RANGED_GROUP = /(?<!slow )units at (long )?range/;

/** The units that a sentence such as "Weak vs. Monks and units at close range." names. */
function named(help: string, side: "Strong" | "Weak", candidates: string[]): string[] {
  const text = help.match(new RegExp(`\\b${side} vs\\. ([^.]+)\\.`, "i"))?.[1] ?? "";
  let rest = text;
  const units = new Set<string>();
  for (const [name, members] of GROUPS) {
    if (!rest.includes(name)) continue;
    rest = rest.replace(name, "");
    for (const slug of members) units.add(slug);
  }
  return candidates.filter(
    (slug) =>
      units.has(slug) ||
      (MELEE_GROUP.test(rest) && COMBAT[slug].range <= 1) ||
      (RANGED_GROUP.test(rest) && COMBAT[slug].range > 1),
  );
}

/**
 * How well the first unit does against the second one, or null when the second one wins the duel and
 * nothing speaks against that result.
 */
function margin(counter: string, target: string): number | null {
  if (counter === "monk" || target === "monk") return Number.POSITIVE_INFINITY;
  const [a, b] = [COMBAT[counter], COMBAT[target]];
  const { onA, onB, winner } = duel(a, b);
  if (winner === "b" && duelCaveat(counter, target) === null) return null;
  const toWin = onB ? onB.hits * a.reload : Number.POSITIVE_INFINITY;
  const toFall = onA ? onA.hits * b.reload : Number.POSITIVE_INFINITY;
  return toFall / toWin;
}

const clearest = (slugs: string[], score: (slug: string) => number | null) =>
  slugs
    .map((slug) => ({ slug, score: score(slug) }))
    .filter((c): c is { slug: string; score: number } => c.score !== null)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_LISTED)
    .map((c) => c.slug);

/** `help` is the English text of the game. Null when neither source names a unit. */
export function unitCounters(slug: string, help: string | undefined): UnitCounters | null {
  if (CHECKED[slug]) return { ...CHECKED[slug], checked: true };
  if (!help || !canDuel(slug)) return null;
  const candidates = [...typicalOpponents(slug), ...(SUPPORT[COMBAT[slug].age] ?? [])].filter(
    (other) => !RAMS.has(other),
  );
  const threats = named(help, "Weak", candidates);
  // The game writes "Strong vs. Infantry" and "Weak vs. Spearman-line" about one unit.
  const prey = named(help, "Strong", candidates).filter((other) => !threats.includes(other));
  const strongVs = clearest(prey, (other) => margin(slug, other));
  const weakVs = clearest(threats, (other) => margin(other, slug));
  return strongVs.length + weakVs.length > 0 ? { strongVs, weakVs, checked: false } : null;
}
