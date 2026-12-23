import { describe, expect, it } from "vitest";
import { unitCounters } from "./unit-counters";

describe("unitCounters", () => {
  it("takes the checked list first", () => {
    expect(unitCounters("knight", "Weak vs. Archery Units.")).toMatchObject({
      weakVs: ["pikeman", "camel-rider", "monk"],
      checked: true,
    });
  });

  it.each([
    [
      "teutonic-knight",
      "Strong vs. melee units. Weak vs. Archery Units and Gunners.",
      ["pikeman", "eagle-warrior", "light-cavalry", "camel-rider"],
      ["cavalry-archer", "crossbowman"],
    ],
    ["hussar", "Weak vs. Spearman-line and Camel Riders.", [], ["heavy-camel-rider", "halberdier"]],
    ["galleon", "Strong vs. Hulk-line. Weak vs. Fire Ships.", ["carrack"], ["fast-fire-ship"]],
  ])("turns the text of the game about the %s into units", (slug, help, strongVs, weakVs) => {
    expect(unitCounters(slug, help)).toEqual({ strongVs, weakVs, checked: false });
  });

  it("does not list one unit on both sides", () => {
    const help = "Strong vs. Infantry. Weak vs. Spearman-line.";
    expect(unitCounters("mangudai", help)).toEqual({
      strongVs: ["long-swordsman", "eagle-warrior"],
      weakVs: ["pikeman"],
      checked: false,
    });
  });

  it("drops a named unit that loses the duel for no special reason", () => {
    expect(unitCounters("fire-ship", "Weak vs. Hulk-line.")).toBeNull();
  });

  it.each([
    ["trebuchet", "Strong vs. buildings."],
    ["paladin", undefined],
  ])("has no answer for a %s with the text %s", (slug, help) => {
    expect(unitCounters(slug, help)).toBeNull();
  });
});
