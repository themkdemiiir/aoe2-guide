import counters from "@data/counters.json";
import { describe, expect, it } from "vitest";
import { counterReason } from "./counter-reason";

describe("counterReason", () => {
  it.each([
    ["pikeman", "knight", "+22 bonus damage, costs less"],
    ["archer", "man-at-arms", "shoots from 4 tiles away"],
    ["monk", "knight", "converts it from 9 tiles away"],
    ["man-at-arms", "spearman", "hits harder"],
    ["mangonel", "monk", "kills it in one hit, more health"],
  ])("says why a %s beats a %s", (winner, loser, reason) => {
    expect(counterReason(winner, loser, "en")).toBe(reason);
  });

  it("has a reason for every counter that the site names", () => {
    const pairs = Object.entries(counters.units).flatMap(([loser, { weakVs }]) =>
      weakVs.map((winner) => [winner, loser]),
    );
    const silent = pairs.filter(([winner, loser]) => counterReason(winner, loser, "tr") === "");
    expect(silent).toEqual([]);
  });

  it("stops when nothing speaks for the winner", () => {
    expect(() => counterReason("militia", "champion", "en")).toThrow(
      "no reason why militia beats champion",
    );
  });
});
