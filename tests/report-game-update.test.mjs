import { describe, expect, it } from "vitest";
import { buildReport, dataChanged } from "../scripts/report-game-update.mjs";

const unit = (hp, bonus) => ({
  LanguageNameId: 5000,
  internal_name: "ARCHR",
  HP: hp,
  Cost: { Wood: 25 },
  Attacks: [{ Class: 27, Amount: bonus }],
});
const tree = (indexes) => ({
  nodes: [{ kind: "tech", name: { en: "Loom" } }],
  civs: { britons: indexes },
});
const slices = ({ hp = 30, bonus = 3, loom = [0], civs, units } = {}) => ({
  units: units ?? { 4: unit(hp, bonus) },
  unitNames: { 26000: "Create <b>Archer</b> (cost)" },
  techs: { 22: { ID: 22, internal_name: "Loom" } },
  treeNodes: [[22, "Loom", "Tech"]],
  civs: civs ?? { Britons: { help_en: "Foot Archer civilization<br>• Shepherds +25%" } },
  civTree: tree(loom),
});
const site = {
  builds: [
    {
      slug: "maa-archers",
      data: { civsRecommended: ["franks"], checkedPatch: "188329", note: "Make 3 Archers" },
    },
    { slug: "drush", data: { civsRecommended: ["britons"], note: "Make Militia" } },
  ],
  civPages: new Set(["britons"]),
  unitPages: new Set(["archer"]),
  civIdMaps: { "src/data/civ-id-map.json": new Set(["britons"]) },
};

describe("buildReport", () => {
  it("lists a stat change with old and new value and the builds that name the unit", () => {
    const report = buildReport(slices(), slices({ hp: 35, bonus: 4 }), site);
    expect(report).toContain("- **Archer** (id 4): HP: 30 → 35, Attacks.class27: 3 → 4");
    expect(report).toContain("- `maa-archers` (checked on 188329): Archer");
    expect(report).not.toContain("`drush`");
  });

  it("lists a tree change and the builds that recommend the civ", () => {
    const report = buildReport(slices(), slices({ loom: [] }), site);
    expect(report).toContain("- **britons**: removed tech Loom");
    expect(report).toContain("- `drush` (never checked): civ britons");
  });

  it("warns about a new civ with no id and no page", () => {
    const civs = { ...slices().civs, Danes: { help_en: "Infantry civilization" } };
    const report = buildReport(slices(), slices({ civs }), site);
    expect(report).toContain("WARNING: civ `danes` has no id in `src/data/civ-id-map.json`");
    expect(report).toContain("## Pages without content yet\n\n- civ `danes`");
  });

  it("lists a removed unit", () => {
    const report = buildReport(slices(), slices({ units: {} }), site);
    expect(report).toContain("## Removed units\n\n- Archer (id 4)");
  });

  it("says so when nothing changed", () => {
    expect(buildReport(slices(), slices(), site)).toBe("No game data changes.\n");
  });
});

describe("dataChanged", () => {
  it.each([
    [{ sha: "b" }, 30, false],
    [{ sha: "b" }, 35, true],
  ])("ignores the provenance %o and sees hp %i as changed: %s", (provenance, hp, changed) => {
    const base = { units: { provenance: { sha: "a" }, units: { 4: { HP: 30 } } } };
    const head = { units: { provenance, units: { 4: { HP: hp } } } };
    expect(dataChanged(base, head)).toBe(changed);
  });
});
