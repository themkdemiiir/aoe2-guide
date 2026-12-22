import { describe, expect, it } from "vitest";
import type { Rate } from "./rates";
import { hasTier } from "./tier-list";

describe("hasTier", () => {
  it.each<[string, Rate, boolean]>([
    ["a rate near 50% of many games", [49.7, 1500], true],
    ["a high rate that its games do not prove", [57.5, 134], false],
    ["a high rate that its games prove", [62, 200], true],
    ["fewer than 100 games", [80, 60], false],
  ])("%s", (_, rate, expected) => {
    expect(hasTier(rate)).toBe(expected);
  });
});
