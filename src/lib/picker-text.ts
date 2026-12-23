import type { Locale } from "@/i18n/locales";
import { t } from "@/i18n/utils";

/** The attributes that let a visitor type in a long select (src/scripts/picker.ts). */
export const pickerText = (lang: Locale) => ({
  "data-picker": t(lang, "filter.none"),
  "data-picker-hint": t(lang, "filter.typing"),
});
