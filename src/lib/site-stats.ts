// The facts about the win-rate data that several pages show.
import civMeta from "@data/civ-meta.json";
import type { Locale } from "@/i18n/locales";
import { t } from "@/i18n/utils";
import { longDate, numberLocale } from "./dates";

export type Period = { patch: string; from: string; to: string };
export const PERIOD: Period = civMeta.period;
/** The numbers of the game updates, newest first. */
export const PATCHES: string[] = civMeta.patches.map((p) => p.patch);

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
