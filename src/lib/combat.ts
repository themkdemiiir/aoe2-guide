// Damage between two units, from the numbers of src/data/unit-combat.json.
//
// The game adds up one part for each attack class that the target has an armor value for: the attack
// of the class minus the armor, never below zero. A hit takes one hit point at least.
export interface Combatant {
  hp: number;
  /** Seconds between two attacks. */
  reload: number;
  range: number;
  /** A target closer than this is safe. Missing for most units. */
  minRange?: number;
  /** Amount by class id. Class 3 is base pierce and class 4 is base melee. */
  attack: Record<string, number>;
  armor: Record<string, number>;
}

/** The attack value on the unit's card in the game. */
export const cardAttack = ({ attack }: Combatant) => Math.max(attack[3] ?? 0, attack[4] ?? 0);

export const canAttack = (unit: Combatant) => Object.values(unit.attack).some((n) => n > 0);

export function damagePerHit(attacker: Combatant, target: Combatant): number {
  let damage = 0;
  for (const [id, amount] of Object.entries(attacker.attack)) {
    const armor = target.armor[id];
    if (armor !== undefined) damage += Math.max(0, amount - armor);
  }
  return Math.max(1, damage);
}

export interface Attack {
  damage: number;
  hits: number;
  /** Time from the first hit to the last one. */
  seconds: number;
}

/** A melee unit fights from the tile next to its target. */
const MELEE_REACH = 1;

/** True when the target fights from inside the minimum range of the attacker, as Knights do to a Mangonel. */
export const isTooClose = (attacker: Combatant, target: Combatant) =>
  (attacker.minRange ?? 0) > Math.max(target.range, MELEE_REACH);

/** Null when the attacker cannot hit: a Monk has no attack, and a Mangonel no shot at a close unit. */
export function attackOn(attacker: Combatant, target: Combatant): Attack | null {
  if (!canAttack(attacker) || isTooClose(attacker, target)) return null;
  const damage = damagePerHit(attacker, target);
  const hits = Math.ceil(target.hp / damage);
  return { damage, hits, seconds: (hits - 1) * attacker.reload };
}

/** Who wins when both units hit each other from the same moment on, and with how many hit points. */
export function duel(a: Combatant, b: Combatant) {
  const onB = attackOn(a, b);
  const onA = attackOn(b, a);
  const timeA = onB?.seconds ?? Number.POSITIVE_INFINITY;
  const timeB = onA?.seconds ?? Number.POSITIVE_INFINITY;
  if (timeA === timeB) return { onA, onB, winner: null, hpLeft: 0 };
  const [winner, taken, seconds] =
    timeA < timeB ? ([a, onA, timeA] as const) : ([b, onB, timeB] as const);
  const loser = winner === a ? b : a;
  const hitsTaken = taken ? Math.floor(seconds / loser.reload) + 1 : 0;
  return {
    onA,
    onB,
    winner: winner === a ? ("a" as const) : ("b" as const),
    hpLeft: winner.hp - hitsTaken * (taken?.damage ?? 0),
  };
}
