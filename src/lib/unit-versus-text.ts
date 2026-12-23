// The words of the unit comparison, for the pages that render it at build time.
import type { Locale } from "@/i18n/locales";
import { t } from "@/i18n/utils";
import { numberLocale } from "./dates";
import { AGE_KEYS, RESOURCES } from "./unit-data";
import type { UnitVersusText } from "./unit-versus";

const STRINGS = [
  "wins",
  "even",
  "won",
  "wonSolo",
  "wonCost",
  "lost",
  "tie",
  "needs",
  "caveat.close",
  "caveat.range",
  "caveat.cost",
  "damage",
  "hits",
  "time",
  "seconds",
  "hp",
  "attack",
  "meleeArmor",
  "pierceArmor",
  "range",
  "minRange",
  "speed",
  "reload",
  "cost",
  "bonus",
  "age",
  "building",
  "value",
] as const;

type DuelString = (typeof STRINGS)[number] | (typeof RESOURCES)[number] | (typeof AGE_KEYS)[number];
/** Typed keys, so the type check finds a word that the table uses and this list lacks. */
export type DuelStrings = Record<DuelString, string>;

export const unitVersusText = (lang: Locale): UnitVersusText => ({
  lang,
  locale: numberLocale(lang),
  strings: {
    ...Object.fromEntries(STRINGS.map((key) => [key, t(lang, `duel.${key}`)])),
    ...Object.fromEntries(RESOURCES.map((r) => [r, t(lang, `res.${r}`)])),
    ...Object.fromEntries(AGE_KEYS.map((age) => [age, t(lang, `ageFull.${age}`)])),
  } as DuelStrings,
});
