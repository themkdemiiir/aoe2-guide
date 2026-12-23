// Every technology of the game, from src/data/techs.json.
import techData from "@data/techs.json";
import type { UnitNumbers } from "./unit-data";

export interface Tech {
  name: { en: string; tr: string };
  /** The text of the game. */
  effect: { en: string; tr: string };
  /** The age in which a civ researches it. 1 is the Dark Age and 4 is the Imperial Age. */
  age: number;
  building: number;
  cost: UnitNumbers["cost"];
  seconds: number;
  /** The civs that can research it. */
  civs: string[];
}

export const TECHS = techData.techs as unknown as Record<string, Tech>;
export const TECH_BUILDINGS = techData.buildings as Record<string, { en: string; tr: string }>;
