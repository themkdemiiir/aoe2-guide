// The facts about the win-rate data that several pages show.
import civMeta from "@data/civ-meta.json";
import patchIndex from "@data/patch-index.json";
import type { Locale } from "@/i18n/locales";
import { t } from "@/i18n/utils";
import { longDate, numberLocale } from "./dates";
import type { HistoryText } from "./update-history";

export type Period = { patch: string; from: string; to: string };
export const PERIOD: Period = civMeta.period;
/** The numbers of the game updates, newest first. */
export const PATCHES: string[] = civMeta.patches.map((p) => p.patch);

/** The updates that follow a period without games in the archive. `history.gap` names the periods. */
const AFTER_GAP = new Set([177723, 188329]);

/** Every update of the win-rate data, oldest first, with its release date. */
export const UPDATES = PATCHES.map((patch) => {
  const build = patchIndex.builds.find((b) => String(b.build) === patch);
  if (!build) throw new Error(`patch-index.json has no release date for update ${patch}`);
  return { patch, released: build.released, afterGap: AFTER_GAP.has(build.build) };
}).reverse();

export const historyText = (lang: Locale): HistoryText => ({
  locale: numberLocale(lang),
  gamesWord: t(lang, "stats.games"),
  updateName: t(lang, "stats.update"),
  updateNames: t(lang, "history.updates"),
  update: t(lang, "history.update"),
  released: t(lang, "history.released"),
  winRate: t(lang, "history.winRate"),
  numbers: t(lang, "history.numbers"),
  gap: t(lang, "history.gap"),
});

export const patchName = (patch: string, lang: Locale) =>
  t(lang, "stats.update").replace("{patch}", patch);

/** The period of a number for readers. Null is the archive of the years before. */
export const periodText = (period: Period | null, lang: Locale) =>
  period
    ? t(lang, "compare.current")
        .replace("{patch}", period.patch)
        .replace("{from}", longDate(period.from, lang))
        .replace("{to}", longDate(period.to, lang))
    : t(lang, "compare.archive");

/** Ranked 1v1 games of the current period. Two civs play each game. */
export const GAMES_1V1 = civMeta.appearances["1v1"] / 2;

export const gamesText = (games: number, lang: Locale) =>
  `${new Intl.NumberFormat(numberLocale(lang)).format(games)} ${t(lang, "stats.games")}`;
