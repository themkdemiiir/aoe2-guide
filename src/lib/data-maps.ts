// The map pages that come from ranked data. The stat files spell one map in several ways
// (golden_pit, goldenpit), so every spelling leads to one page, with the numbers of the spelling that
// has the most games. The map index and the [map] route both use this list.
import mapMeta from "@data/map-meta.json";
import { canon, mapName } from "./map-names";
import { verdict } from "./rates";
import type { Period } from "./site-stats";

export type MapCiv = { civ: string; games: number; winRate: number };
type Bucket = MapCiv[];
type MetaMap = {
  /** Null for a map that is not in the current week. Its numbers come from the archive. */
  period: Period | null;
  games: { "1v1": number; team: number };
  "1v1": Record<string, Bucket> | null;
  team: Record<string, Bucket> | null;
};
const META_MAPS = (mapMeta as unknown as { maps: Record<string, MetaMap> }).maps;

// Live addresses that differ from the name of the map.
const FIXED_SLUGS: Record<string, string> = { megarandom: "mega-random", passage: "passage" };

/** The address comes from the name, because the spelling of a key changes from file to file. */
const slugOf = (key: string) =>
  FIXED_SLUGS[canon(key)] ??
  mapName(key)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");

// A list of fewer civs is no ranking: "the best civ" means nothing among three.
const MIN_RANKED_CIVS = 10;

/** Only the rating brackets with a usable ranking. Null when the ladder as a whole has none. */
function rankedBuckets(ladder: MetaMap["team"]): MetaMap["team"] {
  const kept = Object.entries(ladder ?? {}).filter(([, rows]) => rows.length >= MIN_RANKED_CIVS);
  return kept.some(([bucket]) => bucket === "all") ? Object.fromEntries(kept) : null;
}

/** The numbers of one map-meta key. A ladder without a usable ranking is null. */
export function mapData(key: string): MetaMap {
  const map = META_MAPS[key];
  return { ...map, "1v1": rankedBuckets(map["1v1"]), team: rankedBuckets(map.team) };
}

/** The civs whose games prove more than half of the wins, the best one first. */
export const leaders = (rows: MapCiv[] = []) =>
  rows.filter(({ winRate, games }) => verdict([winRate, games]) === "ahead");

export interface DataMap {
  key: string; // raw aoestats key with the most games, e.g. "golden_pit"
  slug: string; // page address, e.g. "golden-pit"
  games: number; // total ranked appearances (1v1 + team) for that key
  period: Period | null;
}

/**
 * Every archived map with a usable ranking, one entry per canonical map (the
 * highest-volume variant wins): the maps of the current week by games, then the archive by games.
 */
export function dedupedMetaMaps(): DataMap[] {
  const bySlug = new Map<string, DataMap>();
  for (const [k, v] of Object.entries(META_MAPS)) {
    const { "1v1": solo, team } = mapData(k);
    if (!solo && !team) continue;
    const slug = slugOf(k);
    const games = v.games["1v1"] + v.games.team;
    const cur = bySlug.get(slug);
    if (!cur || games > cur.games) bySlug.set(slug, { key: k, slug, games, period: v.period });
  }
  return [...bySlug.values()].sort(
    (a, b) => Number(b.period !== null) - Number(a.period !== null) || b.games - a.games,
  );
}

const KEYS = new Map(dedupedMetaMaps().map(({ slug, key }) => [slug, key]));

/** The map-meta key with the numbers of a map page. */
export const metaKeyOf = (slug: string) => KEYS.get(slug);

/** The page of a map, for any spelling of its key. Undefined when the map has no page. */
export function mapSlug(key: string): string | undefined {
  const slug = slugOf(key);
  return KEYS.has(slug) ? slug : undefined;
}
