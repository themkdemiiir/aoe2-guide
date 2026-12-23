// Paths of the game pictures.
import iconMap from "@data/icon-map.json";

const { civs, units, techs } = iconMap as unknown as Record<
  "civs" | "units" | "techs",
  Record<string, string>
>;

function pathOf(paths: Record<string, string>, slug: string): string {
  const path = paths[slug];
  if (!path) throw new Error(`icon-map.json has no picture for "${slug}"`);
  return path;
}

/** The shield of a civ. scripts/optimize-images.mjs writes the three widths. */
export const crest = (slug: string, width: 24 | 64 | 108) =>
  pathOf(civs, slug).replace(".png", `-${width}.webp`);

// The portraits keep the number of the picture in the icon map.
const unitNumber = (slug: string) => pathOf(units, slug).replace(/^.*\/|\.png$/g, "");

/** The portrait of a unit for lists and tables, 96 x 96. */
export const unitIcon = (slug: string) => `/images/game/units/${unitNumber(slug)}-96.webp`;

/** The picture of a technology, 48 x 48. */
export const techIcon = (slug: string) => pathOf(techs, slug);

/** The large portrait of a unit, 256 x 256. */
export const unitPortrait = (slug: string) => `/images/game/units/${unitNumber(slug)}.webp`;
