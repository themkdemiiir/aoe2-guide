import { describe, expect, it } from "vitest";
import type { Cube } from "./cube-query";
import { rankCivs } from "./rank-civs";

const cube: Cube = {
  civs: ["britons", "franks"],
  elos: ["<1000", "1000-1199", "2000-2199"],
  maps: ["arabia", "arena"],
  months: [{ patch: "188329" }, { patch: "162286" }],
  rows: [
    [0, 0, 0, 0, 100, 40],
    [0, 2, 1, 1, 300, 180],
    [1, 1, 0, 0, 50, 30],
  ],
};

describe("rankCivs", () => {
  it("adds up every slice without a filter", () => {
    const rates = rankCivs(cube, {});
    expect([...rates.keys()]).toEqual(["britons", "franks"]);
    expect(rates.get("britons")).toEqual([expect.closeTo(55), 400]);
    expect(rates.get("franks")).toEqual([expect.closeTo(60), 50]);
  });

  it("keeps only the rows of the filter", () => {
    expect(rankCivs(cube, { map: "arabia", patch: "188329" }).get("britons")).toEqual([40, 100]);
    expect(rankCivs(cube, { elo: "cum:2000" })).toEqual(new Map([["britons", [60, 300]]]));
  });

  it("gives no civ for a map that the cube does not hold", () => {
    expect(rankCivs(cube, { map: "nomad" }).size).toBe(0);
  });
});
