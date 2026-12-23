// Short answers as rows with a picture. The home page renders the first choice at build time, and the
// browser renders every later one, both with `answerHtml`. Other pages use `answerRow`.
import { esc } from "@/scripts/html";
import { flip, percentFormat, type Rate, verdict } from "./rates";

/** Something with a page and a picture. */
export type Thing = [name: string, href: string, picture: string];

export interface QuickData {
  locale: string;
  text: Record<
    "more" | "games" | "even" | "builds" | "same" | "few" | "archive" | "current",
    string
  >;
  units: Record<string, Thing>;
  civs: Record<string, Thing>;
  builds: Record<string, [...Thing, note: string]>;
  /** The units that beat a unit, and why. */
  beats: Record<string, [unit: string, reason: string][]>;
  /** The best civs of a map, the games behind them, and the page of the map. */
  maps: Record<string, { href: string; note: string; best: [civ: string, rate: number][] }>;
  /** The build orders for a level. */
  levels: Record<string, string[]>;
  /** The win rate of the first civ in tenths of a percent, the games, and the period of the games. */
  pairs: Record<string, [tenths: number, games: number, period: "archive" | "current"]>;
  /** The addresses of the pages with the full answers. */
  pages: { compare: string; builds: string };
}

export type Question = "beats" | "versus" | "map" | "build";

export const answerRow = ([name, href, picture]: Thing, value = "", extra = "", side = "") =>
  `<li${side ? ` data-side="${side}"` : ""}><a href="${esc(href)}"><img src="${esc(picture)}" alt="" width="56" height="56"><span><b>${esc(name)}</b>${extra ? `<small>${esc(extra)}</small>` : ""}</span>${value ? `<strong>${esc(value)}</strong>` : ""}</a></li>`;

function pairAnswer(a: string, b: string, data: QuickData): string {
  if (a === b) return `<p>${esc(data.text.same)}</p>`;
  const packed = data.pairs[a < b ? `${a}|${b}` : `${b}|${a}`];
  if (!packed) return `<p>${esc(data.text.few)}</p>`;
  const rate: Rate = a < b ? [packed[0] / 10, packed[1]] : flip([packed[0] / 10, packed[1]]);
  const percent = percentFormat(data.locale);
  const games = data.text.games
    .replace("{n}", new Intl.NumberFormat(data.locale).format(rate[1]))
    .replace("{period}", data.text[packed[2]]);
  const note = verdict(rate) === "even" ? `${games} ${data.text.even}` : games;
  return `<ul>${answerRow(data.civs[a], percent(rate[0]), "", "a")}${answerRow(data.civs[b], percent(100 - rate[0]), "", "b")}</ul>
    <div class="ask-split" style="--split:${rate[0]}%"></div><p>${esc(note)}</p>`;
}

/** The answer to a question, and a link to the page that says more. */
export function answerHtml(question: Question, [first, second]: string[], data: QuickData): string {
  const more = (href: string, label = data.text.more) =>
    `<a class="text-link" href="${esc(href)}">${esc(label)}</a>`;
  switch (question) {
    case "beats":
      return `<ul>${data.beats[first].map(([slug, reason]) => answerRow(data.units[slug], "", reason)).join("")}</ul>${more(data.units[first][1])}`;
    case "versus":
      return `${pairAnswer(first, second, data)}${more(`${data.pages.compare}?a=${first}&b=${second}`)}`;
    case "map": {
      const percent = percentFormat(data.locale);
      const { best, href, note } = data.maps[first];
      return `<ul>${best.map(([civ, rate]) => answerRow(data.civs[civ], percent(rate))).join("")}</ul><p>${esc(note)}</p>${more(href)}`;
    }
    case "build":
      return `<ul>${data.levels[first]
        .map((slug) => {
          const [name, href, picture, note] = data.builds[slug];
          return answerRow([name, href, picture], "", note);
        })
        .join("")}</ul>${more(data.pages.builds, data.text.builds)}`;
  }
}
