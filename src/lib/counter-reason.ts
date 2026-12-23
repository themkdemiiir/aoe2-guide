// Why a unit beats another one, in a few words from the game data.
import type { Locale } from "@/i18n/locales";
import { t } from "@/i18n/utils";
import { attackOn, damagePerHit } from "./combat";
import { COMBAT, totalCost } from "./unit-data";

const MELEE = "4";
const PIERCE = "3";

/** The bonus damage of a hit after the armor of the target. */
function bonusOn(attacker: string, target: string): number {
  const { armor } = COMBAT[target];
  return Object.entries(COMBAT[attacker].attack)
    .filter(([armorClass]) => armorClass !== MELEE && armorClass !== PIERCE && armorClass in armor)
    .reduce((sum, [armorClass, amount]) => sum + Math.max(0, amount - armor[armorClass]), 0);
}

/** The two strongest reasons, for example "+22 bonus damage, cheaper". */
export function counterReason(winner: string, loser: string, lang: Locale): string {
  const [a, b] = [COMBAT[winner], COMBAT[loser]];
  const say = (
    key:
      | "converts"
      | "bonus"
      | "oneHit"
      | "range"
      | "faster"
      | "cheaper"
      | "tougher"
      | "harder"
      | "quicker",
    n = 0,
  ) => t(lang, `reason.${key}`).replace("{n}", String(n));
  if (winner === "monk") return say("converts", a.range);
  const bonus = bonusOn(winner, loser);
  const reasons = [
    ...(bonus > 0 ? [say("bonus", bonus)] : []),
    ...(attackOn(a, b)?.hits === 1 ? [say("oneHit")] : []),
    ...(a.range > b.range + 1 ? [say("range", a.range)] : []),
    ...(a.speed > b.speed ? [say("faster")] : []),
    ...(totalCost(a) < totalCost(b) ? [say("cheaper")] : []),
    ...(a.hp > b.hp ? [say("tougher")] : []),
    ...(damagePerHit(a, b) > damagePerHit(b, a) ? [say("harder")] : []),
    ...(a.reload < b.reload ? [say("quicker")] : []),
  ].slice(0, 2);
  if (reasons.length === 0)
    throw new Error(`counter-reason: no reason why ${winner} beats ${loser}`);
  return reasons.join(", ");
}
