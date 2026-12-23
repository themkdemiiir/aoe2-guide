// The parts of the unit comparison page that change with a choice. The page renders them at build
// time for the first pair, and the browser renders them again.
import { esc } from "@/scripts/html";
import { bonusDamage } from "./armor-classes";
import { type Attack, cardAttack, duel, isTooClose } from "./combat";
import { AGE_KEYS, BUILDINGS, COMBAT, RESOURCES, totalCost, type UnitNumbers } from "./unit-data";
import type { DuelStrings } from "./unit-versus-text";

export interface UnitVersusText {
  lang: "en" | "tr";
  locale: string;
  strings: DuelStrings;
}

const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (_, key) => values[key]);

const nameOf = (slug: string) => COMBAT[slug].name.en;

/** The result of a duel in one sentence. */
export function duelText(slugA: string, slugB: string, { strings }: UnitVersusText) {
  const { winner, hpLeft } = duel(COMBAT[slugA], COMBAT[slugB]);
  if (!winner) return fill(strings.even, { a: nameOf(slugA), b: nameOf(slugB) });
  const [won, lost] = winner === "a" ? [slugA, slugB] : [slugB, slugA];
  return fill(strings.wins, {
    winner: nameOf(won),
    loser: nameOf(lost),
    hp: String(hpLeft),
    max: String(COMBAT[won].hp),
  });
}

/**
 * What a duel of standing units leaves out, the strongest reason first: a target inside the minimum
 * range, shots before the first hit, and a winner that costs more than it kills.
 */
export function duelCaveat(slugA: string, slugB: string): "close" | "range" | "cost" | null {
  const [a, b] = [COMBAT[slugA], COMBAT[slugB]];
  if (isTooClose(a, b) || isTooClose(b, a)) return "close";
  const { winner, hpLeft } = duel(a, b);
  if (!winner) return null;
  const [won, lost] = winner === "a" ? [a, b] : [b, a];
  if (lost.range > 1 && won.range <= 1) return "range";
  return totalCost(won) * (1 - hpLeft / won.hp) > totalCost(lost) ? "cost" : null;
}

function caveatText(slugA: string, slugB: string, { strings }: UnitVersusText) {
  const caveat = duelCaveat(slugA, slugB);
  if (!caveat) return "";
  const { winner } = duel(COMBAT[slugA], COMBAT[slugB]);
  const [won, lost] = winner === "b" ? [slugB, slugA] : [slugA, slugB];
  return fill(strings[`caveat.${caveat}`], {
    winner: nameOf(won),
    loser: nameOf(lost),
    range: String(COMBAT[lost].range),
    minRange: String(COMBAT[lost].minRange),
    winnerCost: String(totalCost(COMBAT[won])),
    loserCost: String(totalCost(COMBAT[lost])),
  });
}

export function unitHeadline(slugA: string, slugB: string, text: UnitVersusText) {
  const { strings } = text;
  const { onA, onB, winner, hpLeft } = duel(COMBAT[slugA], COMBAT[slugB]);
  // One unit wins the duel and the other one wins for the same resources, so both sides say how.
  const byCost = duelCaveat(slugA, slugB) === "cost";
  const [won, lost] = byCost ? (["wonSolo", "wonCost"] as const) : (["won", "lost"] as const);
  const side = (id: "a" | "b", attack: Attack | null) => ({
    name: nameOf(id === "a" ? slugA : slugB),
    /** The health at the end, in percent. */
    health: winner === id ? (hpLeft / COMBAT[id === "a" ? slugA : slugB].hp) * 100 : 0,
    result: strings[winner === null ? "tie" : winner === id ? won : lost],
    hits: fill(strings.needs, { n: attack ? String(attack.hits) : "–" }),
  });
  return {
    a: side("a", onB),
    b: side("b", onA),
    lead: duelText(slugA, slugB, text),
    caveat: caveatText(slugA, slugB, text),
  };
}

export function unitTableHtml(slugA: string, slugB: string, text: UnitVersusText) {
  const { strings, lang } = text;
  const [a, b] = [COMBAT[slugA], COMBAT[slugB]];
  const { onA, onB } = duel(a, b);
  const number = new Intl.NumberFormat(text.locale, { maximumFractionDigits: 2 });
  const seconds = (value: number) => fill(strings.seconds, { n: number.format(value) });
  const cost = (unit: UnitNumbers) =>
    `<span class="cost">${RESOURCES.filter((r) => unit.cost[r])
      .map(
        (r) =>
          `<span><img src="/images/aoe2/${r}.png" alt="${esc(strings[r])}" width="20" height="20">${unit.cost[r]}</span>`,
      )
      .join("")}</span>`;
  const bonus = (unit: UnitNumbers) =>
    bonusDamage(unit.attack, lang)
      .map(({ name, amount }) => `+${amount} ${esc(name)}`)
      .join("<br>") || "–";

  // A row with a `better` function marks the stronger value.
  type Row = [label: string, a: string, b: string, better?: number];
  const compare = (
    label: string,
    valueA: number,
    valueB: number,
    show: (n: number) => string,
    less = false,
  ): Row => [label, show(valueA), show(valueB), (valueA - valueB) * (less ? -1 : 1)];
  const plain = (n: number) => number.format(n);
  const attack = (label: string, key: keyof Attack, show: (n: number) => string, less: boolean) =>
    onA && onB
      ? compare(label, onB[key], onA[key], show, less)
      : ([label, onB ? show(onB[key]) : "–", onA ? show(onA[key]) : "–"] satisfies Row);

  const rows: Row[] = [
    attack(strings.damage, "damage", plain, false),
    attack(strings.hits, "hits", plain, true),
    attack(strings.time, "seconds", seconds, true),
    compare(strings.hp, a.hp, b.hp, plain),
    compare(strings.attack, cardAttack(a), cardAttack(b), plain),
    compare(strings.meleeArmor, a.armor[4] ?? 0, b.armor[4] ?? 0, plain),
    compare(strings.pierceArmor, a.armor[3] ?? 0, b.armor[3] ?? 0, plain),
    compare(strings.range, a.range, b.range, plain),
    ...(a.minRange || b.minRange
      ? [[strings.minRange, plain(a.minRange ?? 0), plain(b.minRange ?? 0)] satisfies Row]
      : []),
    compare(strings.speed, a.speed, b.speed, plain),
    compare(strings.reload, a.reload, b.reload, seconds, true),
    [strings.cost, cost(a), cost(b)],
    [strings.bonus, bonus(a), bonus(b)],
    [strings.age, ...([a, b].map((u) => esc(strings[AGE_KEYS[u.age - 1]])) as [string, string])],
    [
      strings.building,
      ...([a, b].map((u) => esc(BUILDINGS[u.building][lang])) as [string, string]),
    ],
  ];
  const cell = (value: string, better: boolean, side: string) =>
    `<td${better ? ` data-better="${side}"` : ""}>${value}</td>`;
  return `<table class="data-table duel-table"><thead><tr><th scope="col"><span class="sr-only">${esc(strings.value)}</span></th><th scope="col" data-side="a">${esc(nameOf(slugA))}</th><th scope="col" data-side="b">${esc(nameOf(slugB))}</th></tr></thead><tbody>${rows
    .map(
      ([label, valueA, valueB, better = 0]) =>
        `<tr><th scope="row">${esc(label)}</th>${cell(valueA, better > 0, "a")}${cell(valueB, better < 0, "b")}</tr>`,
    )
    .join("")}</tbody></table>`;
}
