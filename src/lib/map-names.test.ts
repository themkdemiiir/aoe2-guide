import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mapName } from "./map-names";

const json = (path: string) => JSON.parse(readFileSync(path, "utf8"));

describe("mapName", () => {
  it("gives one name for every spelling of a map", () => {
    expect(mapName("golden_pit")).toBe("Golden Pit");
    expect(mapName("goldenpit")).toBe("Golden Pit");
    expect(mapName("megarandom")).toBe("MegaRandom");
    expect(mapName("scandanavia")).toBe("Scandinavia");
  });

  it("throws on an unknown map", () => {
    expect(() => mapName("atlantis2")).toThrow('no name for "atlantis2"');
  });

  it("knows every map key in the stat files", () => {
    const keys = [
      ...json("src/data/civ-cube-dims.json").maps,
      ...Object.keys(json("src/data/map-meta.json").maps),
    ];
    expect(keys.filter((key) => mapName(key) === "")).toEqual([]);
  });
});
