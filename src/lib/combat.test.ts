import { describe, expect, it } from "vitest";
import data from "../data/unit-combat.json";
import { attackOn, type Combatant, cardAttack, damagePerHit, duel } from "./combat";

const units = data.units as unknown as Record<string, Combatant>;

const unit = (over: Partial<Combatant>): Combatant => ({
  hp: 40,
  reload: 2,
  range: 0,
  attack: { 4: 5 },
  armor: { 3: 0, 4: 0 },
  ...over,
});

describe("damagePerHit", () => {
  it("adds a bonus only when the target has the class", () => {
    const spear = unit({ attack: { 4: 3, 8: 15 } });
    expect(damagePerHit(spear, unit({ armor: { 4: 2, 8: 0 } }))).toBe(16);
    expect(damagePerHit(spear, unit({ armor: { 4: 2 } }))).toBe(1);
  });

  it("never lets armor of one class lower the damage of another", () => {
    const attacker = unit({ attack: { 3: 4, 15: 3 } });
    expect(damagePerHit(attacker, unit({ armor: { 3: 9, 15: 0 } }))).toBe(3);
  });

  it("takes at least one hit point", () => {
    expect(damagePerHit(unit({ attack: { 3: 4 } }), unit({ armor: { 3: 6 } }))).toBe(1);
  });
});

describe("attackOn", () => {
  it.each([
    ["knight", "crossbowman", 10, 4, 5.4],
    ["halberdier", "paladin", 36, 5, 12],
    ["archer", "skirmisher", 1, 30, 58],
  ])("%s against %s", (attacker, target, damage, hits, seconds) => {
    const attack = attackOn(units[attacker], units[target]);
    expect(attack?.damage).toBe(damage);
    expect(attack?.hits).toBe(hits);
    expect(attack?.seconds).toBeCloseTo(seconds, 5);
  });

  it("has no answer for a unit without an attack", () => {
    expect(attackOn(unit({ attack: { 4: 0 } }), unit({}))).toBeNull();
  });
});

describe("duel", () => {
  it("names the faster killer and its remaining hit points", () => {
    const strong = unit({ hp: 60, attack: { 4: 20 } });
    const weak = unit({ hp: 40, attack: { 4: 7 } });
    // Two hits, two seconds apart. The other one lands two hits in the same time.
    expect(duel(strong, weak)).toMatchObject({ winner: "a", hpLeft: 46 });
    expect(duel(weak, strong)).toMatchObject({ winner: "b", hpLeft: 46 });
  });

  it("gives the fight to a melee unit inside the minimum range", () => {
    const siege = unit({ range: 7, minRange: 3, attack: { 4: 40 } });
    expect(duel(siege, unit({ hp: 60, range: 0 }))).toMatchObject({
      onB: null,
      winner: "b",
      hpLeft: 60,
    });
    expect(duel(siege, unit({ range: 4 })).winner).toBe("a");
  });

  it("has no winner when both fall in the same moment", () => {
    expect(duel(unit({}), unit({})).winner).toBeNull();
  });
});

it("shows the attack of the unit card", () => {
  expect(cardAttack(units.paladin)).toBe(14);
  expect(cardAttack(units.arbalester)).toBe(6);
});
