import type { Locale } from "@/i18n/locales";

/** The locale for numbers and dates. A page never takes it from the machine that builds it. */
export const numberLocale = (lang: Locale) => (lang === "tr" ? "tr-TR" : "en-US");

/** "2026-12-13" as "13 December 2026" or "13 Aralık 2026". */
export const longDate = (isoDate: string, lang: Locale) =>
  new Intl.DateTimeFormat(lang === "tr" ? "tr-TR" : "en-GB", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T00:00:00Z`));
