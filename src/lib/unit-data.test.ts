import { describe, expect, it } from "vitest";
import { ARMOR_CLASSES, bonusDamage } from "./armor-classes";
import { COMBAT, canDuel, typicalOpponents } from "./unit-data";

describe("typicalOpponents", () => {
  it("gives units of the same age without the unit itself", () => {
    expect(typicalOpponents("archer")).toEqual([
      "man-at-arms",
      "spearman",
      "skirmisher",
      "scout-cavalry",
    ]);
  });

  it("gives ships for a ship", () => {
    expect(typicalOpponents("galleon")).toEqual([
      "fast-fire-ship",
      "carrack",
      "elite-cannon-galleon",
    ]);
  });

  it("names only units that can fight, for every unit of the game that can", () => {
    const slugs = Object.keys(COMBAT).filter(canDuel);
    const opponents = new Set(slugs.flatMap(typicalOpponents));
    expect([...opponents].filter((slug) => !canDuel(slug))).toEqual([]);
  });
});

describe("canDuel", () => {
  it("leaves out units that die with their own hit or have no attack", () => {
    expect(["petard", "monk", "trebuchet", "knight"].map(canDuel)).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });
});

describe("bonusDamage", () => {
  it("lists the bonuses without the base attack, biggest first", () => {
    expect(bonusDamage({ 3: 4, 27: 3, 8: 15, 21: 0 }, "en")).toEqual([
      { name: "Mounted Units", amount: 15 },
      { name: "Spearmen", amount: 3 },
    ]);
  });

  it("has a name for every bonus in the game data", () => {
    const classes = Object.values(COMBAT).flatMap(({ attack }) =>
      Object.keys(attack).filter((id) => id !== "3" && id !== "4" && attack[id] > 0),
    );
    expect([...new Set(classes)].filter((id) => !(id in ARMOR_CLASSES))).toEqual([]);
  });
});
