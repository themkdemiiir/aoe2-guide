import { readdirSync, readFileSync } from "node:fs";
import yaml from "js-yaml";
import { describe, expect, it } from "vitest";
import { counterReason } from "./counter-reason";
import { unitCounters } from "./unit-counters";

const unitFiles = readdirSync("src/content/units");

describe("counterReason", () => {
  it.each([
    ["pikeman", "knight", "+22 bonus damage, costs less"],
    ["archer", "man-at-arms", "shoots from 4 tiles away"],
    ["monk", "knight", "converts it from 9 tiles away"],
    ["man-at-arms", "spearman", "hits harder, attacks faster"],
    ["mangonel", "monk", "kills it in one hit, more health"],
  ])("says why a %s beats a %s", (winner, loser, reason) => {
    expect(counterReason(winner, loser, "en")).toBe(reason);
  });

  it("has a reason for every counter that the site names", () => {
    const pairs = unitFiles.flatMap((file) => {
      const slug = file.replace(".yaml", "");
      const { description } = yaml.load(readFileSync(`src/content/units/${file}`, "utf8")) as {
        description?: { en: string };
      };
      const { strongVs = [], weakVs = [] } = unitCounters(slug, description?.en) ?? {};
      return [...weakVs.map((winner) => [winner, slug]), ...strongVs.map((loser) => [slug, loser])];
    });
    expect(pairs.length).toBeGreaterThan(300);
    const silent = pairs.filter(([winner, loser]) => counterReason(winner, loser, "tr") === "");
    expect(silent).toEqual([]);
  });

  it("stops when nothing speaks for the winner", () => {
    expect(() => counterReason("militia", "champion", "en")).toThrow(
      "no reason why militia beats champion",
    );
  });
});
