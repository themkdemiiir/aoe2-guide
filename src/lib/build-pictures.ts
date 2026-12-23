// The unit that stands for each build order, and the first builds for each level of player.
import { unitIcon, unitPortrait } from "./icons";

/** The unit that the plan is about. A plan without an army shows the Villager. */
const MAIN_UNIT: Record<string, string> = {
  "17pop-japanese-maa-rush": "man-at-arms",
  "17pop-teuton-tower-rush": "villager",
  "18pop-cumans-2tc-boom": "villager",
  "18pop-double-barracks-eagles": "eagle-scout",
  "18pop-feudal-drush": "militia",
  "18pop-scouts": "scout-cavalry",
  "18pop-scouts-into-archers": "archer",
  "18pop-scouts-into-cavalry-archers": "cavalry-archer",
  "19pop-archers": "archer",
  "23pop-fast-castle-boom-arena": "villager",
  "25pop-fast-castle-unique-unit": "janissary",
  "25pop-knight-rush": "knight",
  "28pop-turks-fast-imp": "hand-cannoneer",
  "2range-archers-crossbows": "crossbowman",
  "30pop-fast-imp-generic": "villager",
  "anti-lame-dark-age": "villager",
  "armenian-spear-fc-relic": "spearman",
  "aztec-monk-siege-arena": "monk",
  "champi-rush": "champi-scout",
  "chinese-fast-feudal": "villager",
  "double-stable-scouts": "scout-cavalry",
  "drush-fc": "militia",
  "eagle-range-feudal": "eagle-scout",
  "ethiopian-2range-archers": "archer",
  "fast-castle-boom": "villager",
  "fast-chickens-dark-age": "villager",
  "fc-fortress": "villager",
  "fc-knights-pocket": "knight",
  "fc-light-cav-relic": "light-cavalry",
  "fire-galleys-and-archers": "fire-galley",
  "fishing-ship-build": "fishing-ship",
  "galley-rush": "fire-galley",
  "georgians-healing-scouts": "scout-cavalry",
  "jurchens-fc-fire-lancer": "fire-lancer",
  "khmer-fast-scouts": "scout-cavalry",
  "khmer-fc-knights-scorpions": "scorpion",
  "korean-spear-skirm": "skirmisher",
  "maa-archers": "man-at-arms",
  "maa-into-skirms": "skirmisher",
  "malay-flexible-opening": "archer",
  "men-at-arms-towers": "man-at-arms",
  "mongol-scouts-ca": "cavalry-archer",
  "portuguese-arena-castle-drop": "organ-gun",
  "portuguese-monk-rush": "monk",
  "romans-5-maa": "man-at-arms",
  "saxons-archers-tower": "archer",
  "scouts-into-knights": "knight",
  "scouts-into-skirms": "skirmisher",
  "varangian-scouts-bloodlines": "scout-cavalry",
};

export function mainUnit(slug: string): string {
  const unit = MAIN_UNIT[slug];
  if (!unit) throw new Error(`build-pictures: name the main unit of the build order "${slug}"`);
  return unit;
}

/** The portrait for a build order, 256 x 256. */
export const buildPicture = (slug: string) => unitPortrait(mainUnit(slug));

/** The portrait for a build order in a list, 96 x 96. */
export const buildIcon = (slug: string) => unitIcon(mainUnit(slug));

/** The first plans for each level: economy first, then the attacks that most plans grow from. */
export const STARTERS = {
  new: ["fast-castle-boom", "25pop-knight-rush"],
  basics: ["18pop-scouts", "19pop-archers", "maa-archers"],
  ranked: ["scouts-into-knights", "drush-fc", "30pop-fast-imp-generic"],
} as const;
/** One build order for each kind of plan, for the home page. */
export const PLANS = [
  "18pop-scouts",
  "19pop-archers",
  "maa-archers",
  "25pop-knight-rush",
  "fast-castle-boom",
  "drush-fc",
  "17pop-teuton-tower-rush",
  "fire-galleys-and-archers",
  "30pop-fast-imp-generic",
] as const;
export type Starter = (typeof STARTERS)[keyof typeof STARTERS][number];
