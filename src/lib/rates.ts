// Win rates as readers see them: the margin of a sample, a fair verdict and the bar rows.
// The pages render these rows at build time and the browser renders them again after a choice,
// so both use the functions of this file.
import { esc } from "@/scripts/html";

/** A win rate in percent and the number of games behind it. */
export type Rate = [rate: number, games: number];

/** Half the width of the 95% interval, in percentage points. */
export function margin([rate, games]: Rate): number {
  const p = rate / 100;
  return 1.96 * Math.sqrt((p * (1 - p)) / games) * 100;
}

/** "even" while the 95% interval of the sample still holds 50%. */
export function verdict(rate: Rate): "ahead" | "behind" | "even" {
  const edge = rate[0] - 50;
  if (Math.abs(edge) <= margin(rate)) return "even";
  return edge > 0 ? "ahead" : "behind";
}

/** One rate over several samples, weighted by their games. Null without a game. */
export function pool(rates: Rate[]): Rate | null {
  const games = rates.reduce((sum, [, g]) => sum + g, 0);
  if (games === 0) return null;
  return [rates.reduce((sum, [r, g]) => sum + r * g, 0) / games, games];
}

/** "44.3%" in English and "%44,3" in Turkish. */
export function percentFormat(locale: string) {
  const format = new Intl.NumberFormat(locale, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return (rate: number) => format.format(rate / 100);
}

export const flip = ([rate, games]: Rate): Rate => [100 - rate, games];

export interface RateRow {
  label: string;
  rate: Rate;
  href?: string;
  icon?: string;
  /** Small text after the label, such as a rank. */
  rank?: number;
}

/** The distance from 50% that the end of a bar track stands for, in points. */
export const extentOf = (rows: RateRow[]) =>
  Math.max(5, Math.ceil(Math.max(...rows.map((r) => Math.abs(r.rate[0] - 50)))));

interface RateListOptions {
  locale: string;
  gamesWord: string;
  /** Two civs: a on the left, b on the right, a number for each, and the bar grows to the winner. */
  versus?: boolean;
}

/**
 * Bars from a centre line at 50%. Blue is the subject ahead, red is the subject behind, and an
 * outlined bar is too close to call.
 */
export function rateRowsHtml(rows: RateRow[], { locale, gamesWord, versus }: RateListOptions) {
  if (rows.length === 0) return "";
  const extent = extentOf(rows);
  const percent = percentFormat(locale);
  const count = new Intl.NumberFormat(locale);
  return rows
    .map(({ label, rate, href, icon, rank }) => {
      const edge = rate[0] - 50;
      const toLeft = versus ? edge > 0 : edge < 0;
      const width = (Math.min(extent, Math.abs(edge)) / extent) * 50;
      const even = verdict(rate) === "even" ? " data-even" : "";
      const name = href
        ? `<a class="rate-name" href="${esc(href)}">${esc(label)}</a>`
        : `<span class="rate-name">${esc(label)}</span>`;
      const track = `<span class="rate-track" aria-hidden="true"><span class="rate-fill" data-side="${edge >= 0 ? "a" : "b"}"${even} style="${toLeft ? "right" : "left"}:50%;width:${width.toFixed(1)}%"></span></span>`;
      const value = (shown: number) =>
        `<span class="rate-value"${versus && shown <= 50 ? " data-behind" : ""}>${percent(shown)}</span>`;
      const games = `<span class="rate-games">${count.format(rate[1])} <span class="rate-word">${esc(gamesWord)}</span></span>`;
      return versus
        ? `<li class="rate-row" data-versus>${name}${value(rate[0])}${track}${value(100 - rate[0])}${games}</li>`
        : `<li class="rate-row">${rank ? `<span class="rate-rank">${rank}</span>` : ""}${icon ? `<img src="${esc(icon)}" alt="" width="28" height="28" loading="lazy">` : ""}${name}${track}${value(rate[0])}${games}</li>`;
    })
    .join("");
}
