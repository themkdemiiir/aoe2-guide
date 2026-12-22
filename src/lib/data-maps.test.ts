import { describe, expect, it } from "vitest";
import { dedupedMetaMaps, mapData, mapSlug } from "./data-maps";

describe("mapData", () => {
  it("gives every map page a ladder with enough civs to call one the best", () => {
    const sparse = dedupedMetaMaps().filter(({ key }) => {
      const { "1v1": solo, team } = mapData(key);
      const ladders = [solo, team].filter((ladder) => ladder !== null);
      return ladders.length === 0 || ladders.some((ladder) => ladder.all.length < 10);
    });
    expect(sparse).toEqual([]);
  });

  it("drops the 1v1 ladder of a map that people play in teams", () => {
    expect(mapData("gold_rush")["1v1"]).toBeNull();
    expect(mapData("gold_rush").team).not.toBeNull();
  });
});

describe("mapSlug", () => {
  it("finds the page for every spelling of a map", () => {
    expect(
      ["megarandom", "arabiandesert", "golden_pit", "goldenpit", "scandanavia"].map(mapSlug),
    ).toEqual(["mega-random", "arabian-desert", "golden-pit", "golden-pit", "scandinavia"]);
  });

  it("gives nothing for a map without a page", () => {
    expect(mapSlug("mountain_ridge")).toBeUndefined();
  });
});
