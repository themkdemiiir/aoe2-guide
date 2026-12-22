// The combat numbers of every unit in the game, from src/data/unit-combat.json.
import unitCombat from "@data/unit-combat.json";
import { type Combatant, canAttack } from "./combat";

export interface UnitNumbers extends Combatant {
  name: { en: string; tr: string };
  /** 1 is the Dark Age and 4 is the Imperial Age. */
  age: number;
  building: number;
  /** The civs that can train the unit. */
  civs: string[];
  speed: number;
  cost: Partial<Record<"food" | "wood" | "gold" | "stone", number>>;
}

export const COMBAT = unitCombat.units as unknown as Record<string, UnitNumbers>;
export const BUILDINGS = unitCombat.buildings as Record<string, { en: string; tr: string }>;
export const AGE_KEYS = ["dark", "feudal", "castle", "imperial"] as const;
export const RESOURCES = ["food", "wood", "gold", "stone"] as const;

/** Units that die with their first hit. A duel says nothing about them. */
const SINGLE_USE = new Set([
  "petard",
  "flaming-camel",
  "demolition-raft",
  "demolition-ship",
  "heavy-demolition-ship",
]);

/** Siege for buildings. Its shot lands where a unit stood, so a duel of standing targets misleads. */
const FOR_BUILDINGS = new Set(["trebuchet", "traction-trebuchet"]);

/** A unit that can stand in a duel: it has an attack for units and it survives its own hit. */
export const canDuel = (slug: string) =>
  canAttack(COMBAT[slug]) && !SINGLE_USE.has(slug) && !FOR_BUILDINGS.has(slug);

export const totalCost = ({ cost }: UnitNumbers) =>
  Object.values(cost).reduce((sum, amount) => sum + amount, 0);

const DOCK = 45;
const FEUDAL = ["man-at-arms", "spearman", "archer", "skirmisher", "scout-cavalry"];
const LAND: Record<number, string[]> = {
  1: ["militia", ...FEUDAL],
  2: FEUDAL,
  3: [
    "long-swordsman",
    "pikeman",
    "eagle-warrior",
    "crossbowman",
    "elite-skirmisher",
    "cavalry-archer",
    "light-cavalry",
    "knight",
    "camel-rider",
    "mangonel",
    "battering-ram",
  ],
  4: [
    "champion",
    "halberdier",
    "elite-eagle-warrior",
    "arbalester",
    "elite-skirmisher",
    "hand-cannoneer",
    "heavy-cavalry-archer",
    "hussar",
    "paladin",
    "heavy-camel-rider",
    "siege-onager",
    "siege-ram",
  ],
};
const SHIPS: Record<number, string[]> = {
  2: ["galley", "fire-galley", "hulk"],
  3: ["war-galley", "fire-ship", "war-hulk"],
  4: ["galleon", "fast-fire-ship", "carrack", "elite-cannon-galleon"],
};

/** The common units of the same age that a unit meets, ships for a ship and land units for the rest. */
export function typicalOpponents(slug: string): string[] {
  const { age, building } = COMBAT[slug];
  const group = building === DOCK ? SHIPS[age] : LAND[age];
  if (!group) throw new Error(`unit-data: no opponents for "${slug}" of age ${age}`);
  return group.filter((other) => other !== slug);
}
