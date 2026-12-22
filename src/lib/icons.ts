// Paths of the game pictures.
import iconMap from "@data/icon-map.json";

const { civs, units } = iconMap as unknown as Record<"civs" | "units", Record<string, string>>;

function pathOf(paths: Record<string, string>, slug: string): string {
  const path = paths[slug];
  if (!path) throw new Error(`icon-map.json has no picture for "${slug}"`);
  return path;
}

/** The shield of a civ. scripts/optimize-images.mjs writes the three widths. */
export const crest = (slug: string, width: 24 | 64 | 108) =>
  pathOf(civs, slug).replace(".png", `-${width}.webp`);

export const unitIcon = (slug: string) => pathOf(units, slug);
