// The tier list. The page renders it at build time, and the browser again after a filter change.
import { esc } from "@/scripts/html";
import { margin, percentFormat, type Rate, verdict } from "./rates";

const tierOf = (rate: number) =>
  rate >= 53 ? "S" : rate >= 51 ? "A" : rate >= 49 ? "B" : rate >= 47 ? "C" : "D";

export interface TierCiv {
  name: string;
  href: string;
  crest: string;
  rate: Rate | null;
}

export interface TierListText {
  locale: string;
  /** One word for each tier letter. */
  tiers: Record<string, string>;
  /** The title of the row for civs whose games decide nothing. */
  few: string;
}

/** A rate of fewer games than this gets no tier. */
const MIN_TIER_GAMES = 100;
/** Points. A wider margin than this is wider than a tier, so it decides nothing near 50%. */
const MAX_TIER_MARGIN = 3;

/** True when the games of a civ are enough to put it in a tier. */
export const hasTier = (rate: Rate) =>
  rate[1] >= MIN_TIER_GAMES && !(verdict(rate) === "even" && margin(rate) > MAX_TIER_MARGIN);

export function tierListHtml(civs: TierCiv[], text: TierListText, compact = false): string {
  const percent = percentFormat(text.locale);
  const points = new Intl.NumberFormat(text.locale, { maximumFractionDigits: 0 });
  const byRate = [...civs].sort((a, b) => (b.rate?.[0] ?? 0) - (a.rate?.[0] ?? 0));
  const isRated = ({ rate }: TierCiv) => rate !== null && hasTier(rate);
  const card = (civ: TierCiv) => {
    const img = `<img src="${esc(civ.crest)}" alt="" width="48" height="48" loading="lazy" decoding="async">`;
    const shown = civ.rate ? percent(civ.rate[0]) : "–";
    const wide = civ.rate && margin(civ.rate) > MAX_TIER_MARGIN;
    const spread = wide ? ` <small>±${points.format(margin(civ.rate as Rate))}</small>` : "";
    return `<li><a href="${esc(civ.href)}">${img}<span><b>${esc(civ.name)}</b>${shown}${spread}</span></a></li>`;
  };
  const row = (letter: string, label: string, members: TierCiv[]) =>
    members.length === 0
      ? ""
      : `<section class="tier-row" data-tier="${letter}"><h3 class="tier-head"><b>${letter}</b><span>${esc(label)}</span></h3><ul class="tier-civs">${members.map(card).join("")}</ul></section>`;

  const rated = byRate.filter(isRated);
  const rows = Object.entries(text.tiers).map(([letter, label]) =>
    row(
      letter,
      label,
      rated.filter(({ rate }) => tierOf(rate?.[0] ?? 0) === letter),
    ),
  );
  return `<div class="tier-list"${compact ? " data-compact" : ""}>${rows.join("")}${row(
    "?",
    text.few,
    byRate.filter((c) => !isRated(c)),
  )}</div>`;
}
