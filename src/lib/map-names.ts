// Names for the map keys of the stat files. The files spell one map in several ways
// (`golden_pit`, `goldenpit`), so every lookup goes through `canon`.
import mapsTsv from "../../reference-data/maps.tsv?raw";

/** One identity for all spellings of a map: lower case letters and digits only. */
export const canon = (key: string) => key.toLowerCase().replace(/[^a-z0-9]/g, "");

// Spellings of the stat files that the name table does not hold.
const EXTRA: Record<string, string> = {
  arabiandesert: "Arabian Desert",
  passage: "The Passage",
  scandanavia: "Scandinavia",
};

const NAMES = new Map(Object.entries(EXTRA));
for (const line of mapsTsv.split("\n")) {
  if (!line.trim() || line.startsWith("#")) continue;
  const name = line.split("\t")[1];
  NAMES.set(canon(name), name);
}

/** The name of a map for readers. Throws on an unknown key, so that no raw key reaches a page. */
export function mapName(key: string): string {
  const name = NAMES.get(canon(key));
  if (!name) throw new Error(`map-names: no name for "${key}". Add it to reference-data/maps.tsv.`);
  return name;
}
