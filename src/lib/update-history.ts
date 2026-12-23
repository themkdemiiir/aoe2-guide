// The win rate of a civ after each game update, as a line chart with its numbers in a table.
// The civ page renders it at build time and the explorer renders it in the browser.
import { esc } from "@/scripts/html";
import { margin, percentFormat, pool, type Rate, verdict } from "./rates";

export interface UpdatePoint {
  patch: string;
  /** "2024-10-15" */
  released: string;
  rate: Rate;
  /** The archive has no games for a period before this update. */
  afterGap: boolean;
}

export interface HistoryText {
  locale: string;
  gamesWord: string;
  /** "Update {patch}" */
  updateName: string;
  /** "Updates {from} to {to}" */
  updateNames: string;
  update: string;
  released: string;
  winRate: string;
  numbers: string;
  gap: string;
}

/** Points left and right of 50% that the scale can end on, with the distance between its lines. */
const SCALES = [
  { reach: 2, step: 1 },
  { reach: 4, step: 2 },
  { reach: 6, step: 2 },
  { reach: 10, step: 5 },
  { reach: 15, step: 5 },
  { reach: 20, step: 10 },
  { reach: 30, step: 10 },
  { reach: 50, step: 25 },
];

/** A dot joins the next update until its 95% range is at most this many points on each side. */
const MAX_MARGIN = 2.5;

interface Dot {
  updates: UpdatePoint[];
  rate: Rate;
}

/** The updates between two gaps as dots. An update with few games shares a dot with its neighbours. */
function dotsOf(run: UpdatePoint[]): Dot[] {
  const groups: UpdatePoint[][] = [];
  let open: UpdatePoint[] = [];
  const rateOf = (updates: UpdatePoint[]) => {
    const rate = pool(updates.map((u) => u.rate));
    if (!rate) throw new Error(`no games for update ${updates.map((u) => u.patch).join(", ")}`);
    return rate;
  };
  for (const update of run) {
    open.push(update);
    if (margin(rateOf(open)) <= MAX_MARGIN) {
      groups.push(open);
      open = [];
    }
  }
  if (open.length > 0) {
    if (groups.length > 0) groups[groups.length - 1].push(...open);
    else groups.push(open);
  }
  return groups.map((updates) => ({ updates, rate: rateOf(updates) }));
}

/** @param updates at least one, oldest first */
export function updateHistoryHtml(updates: UpdatePoint[], text: HistoryText): string {
  const percent = percentFormat(text.locale);
  const whole = new Intl.NumberFormat(text.locale, { style: "percent" });
  const count = new Intl.NumberFormat(text.locale);
  const date = new Intl.DateTimeFormat(text.locale, { dateStyle: "medium", timeZone: "UTC" });

  const runs: UpdatePoint[][] = [];
  updates.forEach((update, i) => {
    if (i === 0 || update.afterGap) runs.push([]);
    runs[runs.length - 1].push(update);
  });
  // Each dot has one slot, and a period without games takes a slot of its own.
  let slots = 0;
  const lines = runs.map((run, i) => {
    if (i > 0) slots += 1;
    return dotsOf(run).map((dot) => ({ ...dot, slot: slots++ }));
  });
  const dots = lines.flat();
  const width = 100 / slots;
  const x = (slot: number) => (slot + 0.5) * width;

  const farthest = Math.max(...dots.map(({ rate }) => Math.abs(rate[0] - 50) + margin(rate)));
  const { reach, step } = SCALES.find((s) => s.reach >= farthest) ?? SCALES[SCALES.length - 1];
  const y = (rate: number) => Math.min(100, Math.max(0, ((50 + reach - rate) / (2 * reach)) * 100));
  const at = (slot: number, rate: number) => `${x(slot).toFixed(2)},${y(rate).toFixed(2)}`;

  const shapes = lines.map((line) => {
    const edge = (side: 1 | -1) =>
      line.map(({ slot, rate }) => at(slot, rate[0] + side * margin(rate)));
    const middle = line.map(({ slot, rate }) => at(slot, rate[0]));
    return `<polygon points="${[...edge(1), ...edge(-1).reverse()].join(" ")}"/><polyline points="${middle.join(" ")}"/>`;
  });
  const scale = Array.from({ length: (2 * reach) / step + 1 }, (_, i) => 50 - reach + i * step).map(
    (rate) =>
      `<span class="history-line"${rate === 50 ? " data-even" : ""} style="top:${y(rate).toFixed(2)}%"><span>${whole.format(rate / 100)}</span></span>`,
  );
  const gaps = lines
    .slice(1)
    .map(
      ([first]) =>
        `<span class="history-gap" style="left:${((first.slot - 1) * width).toFixed(2)}%;width:${width.toFixed(2)}%"></span>`,
    );
  const day = (update: UpdatePoint) => date.format(new Date(update.released));
  const columns = dots.map(({ updates: group, rate, slot }, i) => {
    const [first, last] = [group[0], group[group.length - 1]];
    const year = first.released.slice(0, 4);
    const newYear = i === 0 || dots[i - 1].updates[0].released.slice(0, 4) !== year;
    const [name, days] =
      group.length === 1
        ? [text.updateName.replace("{patch}", first.patch), day(first)]
        : [
            text.updateNames.replace("{from}", first.patch).replace("{to}", last.patch),
            `${day(first)} – ${day(last)}`,
          ];
    // A lone dot has no line that shows its band, so it gets its own bar.
    const alone = lines.some((line) => line.length === 1 && line[0].slot === slot);
    const bar = alone
      ? `<span class="history-bar" style="top:${y(rate[0] + margin(rate)).toFixed(2)}%;bottom:${(100 - y(rate[0] - margin(rate))).toFixed(2)}%"></span>`
      : "";
    // The box starts at the dot on the left edge and ends at it on the right, so it never leaves the chart.
    return `<span class="history-slot" style="left:${(slot * width).toFixed(2)}%;width:${width.toFixed(2)}%">${bar}<span class="history-dot"${verdict(rate) === "even" ? " data-even" : ""} style="top:${y(rate[0]).toFixed(2)}%"></span>${newYear ? `<span class="history-year">${year}</span>` : ""}<span class="history-tip" style="translate:-${x(slot).toFixed(0)}%"><b>${percent(rate[0])}</b> ${esc(name)}<br>${days}, ${count.format(rate[1])} ${esc(text.gamesWord)}</span></span>`;
  });
  const rows = updates.map(
    (update) =>
      `<tr><th scope="row">${esc(update.patch)}</th><td>${day(update)}</td><td class="num">${percent(update.rate[0])}</td><td class="num">${count.format(update.rate[1])}</td></tr>`,
  );

  return (
    `<div class="history" aria-hidden="true"><div class="history-plot">${scale.join("")}${gaps.join("")}` +
    `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${shapes.join("")}</svg>${columns.join("")}</div></div>` +
    `${gaps.length > 0 ? `<p class="history-note">${esc(text.gap)}</p>` : ""}` +
    `<details class="history-numbers"><summary>${esc(text.numbers)}</summary><table class="data-table"><thead><tr><th scope="col">${esc(text.update)}</th><th scope="col">${esc(text.released)}</th><th scope="col" class="num">${esc(text.winRate)}</th><th scope="col" class="num">${esc(text.gamesWord)}</th></tr></thead><tbody>${rows.join("")}</tbody></table></details>`
  );
}
