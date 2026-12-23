// Pictures from the game itself (scripts/import-game-art.mjs). Each function throws when the file is
// missing, so that a new map or civ without its picture stops the build. The browser cannot use this file.
import { existsSync } from "node:fs";
import { canon } from "./map-names";

function picture(path: string): string {
  if (!existsSync(`public${path}`))
    throw new Error(`No picture public${path}. Run scripts/import-game-art.mjs.`);
  return path;
}

/** The scene that the game shows for a map in its lobby, 540 x 330. */
export const mapPicture = (slug: string) => picture(`/images/game/maps/${canon(slug)}.webp`);

/** A map from above as a diamond, 420 x 420. */
export const minimap = (slug: string) => picture(`/images/game/minimaps/${canon(slug)}.webp`);

/** The ink drawing of a civ, black lines on a transparent ground, 900 x 477. */
export const civDrawing = (slug: string) => picture(`/images/game/civs/${slug}.webp`);
