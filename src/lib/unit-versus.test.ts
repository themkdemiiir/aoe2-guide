import { describe, expect, it } from "vitest";
import { duelCaveat } from "./unit-versus";

describe("duelCaveat", () => {
  it.each([
    ["knight", "pikeman", "cost"],
    ["pikeman", "knight", "cost"],
    ["man-at-arms", "archer", "range"],
    ["light-cavalry", "mangonel", "close"],
    ["knight", "camel-rider", null],
  ])("gives the reason that a duel of %s and %s leaves out", (a, b, reason) => {
    expect(duelCaveat(a, b)).toBe(reason);
  });
});
