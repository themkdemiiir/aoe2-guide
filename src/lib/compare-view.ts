// The parts of the civ comparison that change with the chosen pair. The page renders the first
// pair at build time and the browser renders every later one, both with the functions below.
import { esc } from "@/scripts/html";
import { flip, margin, percentFormat, type Rate, rateRowsHtml, verdict } from "./rates";

/** `public/matchup-data.json`, written by scripts/build-matchup-data.mjs. */
export interface MatchupData {
  archive: { from: string; to: string };
  period: { patch: string; from: string; to: string };
  elos: string[];
  maps: string[];
  pairs: Record<string, PackedPair>;
}
type Packed = [rateTenths: number, games: number];
interface PackedPair {
  all?: Packed;
  now?: Packed;
  elo: (Packed | 0)[];
  map: [mapIndex: number, rateTenths: number, games: number][];
}

/** One pair, seen from civ a. */
export interface Pair {
  all: Rate | null;
  now: Rate | null;
  elo: { label: string; rate: Rate }[];
  map: { key: string; rate: Rate }[];
}

export function pairOf(data: MatchupData, a: string, b: string): Pair | null {
  const packed = data.pairs[a < b ? `${a}|${b}` : `${b}|${a}`];
  if (!packed) return null;
  const unpack = ([tenths, games]: Packed): Rate =>
    a < b ? [tenths / 10, games] : flip([tenths / 10, games]);
  return {
    all: packed.all ? unpack(packed.all) : null,
    now: packed.now ? unpack(packed.now) : null,
    elo: packed.elo.flatMap((cell, i) =>
      cell ? [{ label: data.elos[i], rate: unpack(cell) }] : [],
    ),
    map: packed.map.map(([index, tenths, games]) => ({
      key: data.maps[index],
      rate: unpack([tenths, games]),
    })),
  };
}

export interface TreeNode {
  name: string;
  icon?: string;
  href?: string;
}

export interface CompareCiv {
  name: string;
  href: string;
  icon: string;
  /** The ink drawing of the civ. */
  drawing: string;
  tagline: string;
  tier: string;
  solo: Rate;
  teamTier: string;
  team: Rate;
  bonuses: string[];
  teamBonus: string;
  units: { name: string; icon?: string; href?: string; stats: string }[];
  techs: { name: string; age: string; effect: string }[];
  army: { name: string; share: number }[];
  /** Indexes into the tree nodes that this civ can train or research. */
  tree: number[];
}

export interface CompareText {
  locale: string;
  games: string;
  /** Names of the maps by key. */
  maps: Record<string, string>;
  /** Periods, already written for the reader. */
  archive: string;
  current: string;
  strings: Record<string, string>;
}

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key]);

export interface Headline {
  /** Where the banner changes from blue to red, in percent of its width. */
  split: number;
  rateA: string;
  rateB: string;
  /** The answer in one sentence, then the period behind it. */
  lead: string;
  detail: string;
}

export function headline(a: CompareCiv, b: CompareCiv, pair: Pair | null, text: CompareText) {
  const { strings } = text;
  const percent = percentFormat(text.locale);
  const count = new Intl.NumberFormat(text.locale);
  const points = new Intl.NumberFormat(text.locale, { maximumFractionDigits: 1 });
  const main = pair?.all ?? pair?.now;
  if (!main) {
    return { split: 50, rateA: "–", rateB: "–", lead: strings.noPair, detail: "" };
  }

  const describe = (rate: Rate) => {
    const result = verdict(rate);
    const [winner, loser, shown] = result === "behind" ? [b, a, flip(rate)] : [a, b, rate];
    return fill(result === "even" ? strings.even : strings.ahead, {
      winner: winner.name,
      loser: loser.name,
      rate: percent(shown[0]),
      games: count.format(rate[1]),
      margin: points.format(margin(rate)),
    });
  };
  const details = [fill(strings.period, { period: pair?.all ? text.archive : text.current })];
  if (pair?.all && pair.now) {
    details.push(`${fill(strings.nowPrefix, { period: text.current })} ${describe(pair.now)}`);
  } else if (pair?.all) {
    details.push(fill(strings.nowMissing, { period: text.current }));
  }
  return {
    split: main[0],
    rateA: percent(main[0]),
    rateB: percent(100 - main[0]),
    lead: describe(main),
    detail: details.join(" "),
  } satisfies Headline;
}

const heading = (label: string, note = "") =>
  `<h2 class="section-title">${esc(label)}</h2>${note ? `<p class="section-note">${esc(note)}</p>` : ""}`;

const linked = (name: string, href?: string) =>
  href ? `<a href="${esc(href)}">${esc(name)}</a>` : esc(name);

type Cell = (civ: CompareCiv, other: CompareCiv) => string;

/** One cell for each civ. The name stands in the cell, because on a phone the two are stacked. */
const sidesHtml = (a: CompareCiv, b: CompareCiv, cell: Cell) =>
  [a, b]
    .map(
      (civ, i) =>
        `<div class="side" data-side="${i ? "b" : "a"}"><p class="side-name"><img src="${esc(civ.icon)}" alt="" width="28" height="28" loading="lazy">${esc(civ.name)}</p>${cell(civ, i ? a : b)}</div>`,
    )
    .join("");

export function bodyHtml(
  a: CompareCiv,
  b: CompareCiv,
  pair: Pair | null,
  nodes: TreeNode[],
  text: CompareText,
) {
  const { strings } = text;
  const percent = percentFormat(text.locale);
  const options = { locale: text.locale, gamesWord: text.games, versus: true };

  const chart = (title: string, note: string, rows: { label: string; rate: Rate }[]) =>
    rows.length
      ? `<section>${heading(title, note)}<p class="rate-legend"><span data-side="a">${esc(fill(strings.aheadLegend, { civ: a.name }))}</span><span data-side="b">${esc(fill(strings.aheadLegend, { civ: b.name }))}</span></p><ul class="rate-list">${rateRowsHtml(rows, options)}</ul></section>`
      : "";
  const charts = pair
    ? chart(strings.byRating, strings.byRatingNote, pair.elo) +
      chart(
        strings.byMap,
        strings.byMapNote,
        pair.map.slice(0, 9).map(({ key, rate }) => ({ label: text.maps[key], rate })),
      )
    : "";

  const only = (civ: CompareCiv, other: CompareCiv) => {
    const items = civ.tree
      .filter((index) => !other.tree.includes(index))
      .map((index) => {
        const { name, icon, href } = nodes[index];
        return `<li>${icon ? `<img src="${esc(icon)}" alt="" width="32" height="32" loading="lazy">` : ""}<span>${linked(name, href)}</span></li>`;
      });
    return items.length
      ? `<ul class="only-list">${items.join("")}</ul>`
      : `<p>${esc(strings.onlyNone)}</p>`;
  };

  const now = (civ: CompareCiv) =>
    `<dl class="now">${[
      [strings.solo, civ.tier, civ.solo],
      [strings.team, civ.teamTier, civ.team],
    ]
      .map(
        ([label, tier, rate]) =>
          `<div><dt>${esc(label)}</dt><dd><span class="tier" data-tier="${esc(tier)}">${esc(tier)}</span> <b>${percent((rate as Rate)[0])}</b></dd></div>`,
      )
      .join("")}</dl>`;

  const list = (items: string[]) =>
    `<ul class="plain-list">${items.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>`;
  const units = (civ: CompareCiv) =>
    `<ul class="unit-list">${civ.units
      .map(
        ({ name, icon, href, stats }) =>
          `<li>${icon ? `<img src="${esc(icon)}" alt="" width="48" height="48" loading="lazy">` : ""}<span><b>${linked(name, href)}</b><small>${esc(stats)}</small></span></li>`,
      )
      .join("")}</ul>`;
  const techs = (civ: CompareCiv) =>
    `<ul class="plain-list">${civ.techs
      .map(
        ({ name, age, effect }) =>
          `<li><b>${esc(name)}</b> (${esc(age)})${effect ? `: ${esc(effect)}` : ""}</li>`,
      )
      .join("")}</ul>`;
  const army = (civ: CompareCiv) =>
    civ.army.length
      ? `<ul class="share-list">${civ.army
          .map(
            ({ name, share }) =>
              `<li><span>${esc(name)}</span><span class="share-track" aria-hidden="true"><span style="width:${share}%"></span></span><b>${percent(share)}</b></li>`,
          )
          .join("")}</ul>`
      : `<p>${esc(strings.armyMissing)}</p>`;

  const row = (title: string, cell: Cell, note = "") =>
    `<section class="fact"><div class="fact-head"><h3>${esc(title)}</h3>${note ? `<p>${esc(note)}</p>` : ""}</div>${sidesHtml(a, b, cell)}</section>`;
  const shield = (civ: CompareCiv) =>
    `<p><img src="${esc(civ.icon)}" alt="" width="40" height="40" loading="lazy">${linked(civ.name, civ.href)}</p>`;

  return `${charts ? `<div class="chart-pair">${charts}</div>` : ""}<section>${heading(strings.only, strings.onlyNote)}<div class="only-pair">${sidesHtml(a, b, only)}</div></section><section class="facts">${heading(strings.facts)}<div class="facts-head" aria-hidden="true">${shield(a)}${shield(b)}</div>${[
    row(strings.now, now, text.current),
    row(strings.bonuses, (civ) => list(civ.bonuses)),
    row(strings.teamBonus, (civ) => `<p>${esc(civ.teamBonus)}</p>`),
    row(strings.uniqueUnits, units),
    row(strings.uniqueTechs, techs),
    row(strings.army, army, strings.armyNote),
  ].join("")}</section>`;
}
