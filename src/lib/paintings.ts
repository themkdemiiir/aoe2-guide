// The header paintings (scripts/import-paintings.mjs) and what each one shows.
const WIDTHS = [800, 1400, 2100] as const;

export type Painting =
  | "town" // a walled town at sunrise
  | "army" // the soldiers of one army side by side
  | "charge" // halberdiers wait for heavy cavalry
  | "lands" // forest, desert, river and sea from above
  | "duel" // a blue and a red commander face each other
  | "clash" // a knight and a pikeman fight
  | "settlement" // villagers in the first minutes of a game
  | "leaders" // leaders of six cultures
  | "war-table" // a map with carved soldiers at night
  | "wall"; // a veteran teaches a recruit on a castle wall

/** The one WebP of a painting, for a browser without AVIF. */
export const paintingFallback = (name: Painting) => `/images/paintings/${name}-1400.webp`;

export const paintingSet = (name: Painting) =>
  WIDTHS.map((width) => `/images/paintings/${name}-${width}.avif ${width}w`).join(", ");
