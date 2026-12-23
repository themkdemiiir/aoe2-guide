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

export const paintingSrc = (name: Painting, width: (typeof WIDTHS)[number]) =>
  `/images/paintings/${name}-${width}.webp`;

export const paintingSet = (name: Painting) =>
  WIDTHS.map((width) => `${paintingSrc(name, width)} ${width}w`).join(", ");
