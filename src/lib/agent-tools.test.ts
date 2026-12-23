import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { agentTools } from "./agent-tools";

const FRANKS = { slug: "franks", name: { en: "Franks", tr: "Franks" }, tagline: "Cavalry" };
const tools = agentTools({
  load: async (path) =>
    path === "/data/civs.json"
      ? { items: [FRANKS] }
      : JSON.parse(readFileSync(`public${path}`, "utf8")),
  search: async (query) => [{ title: query, url: "https://aoe2guide.com/en/", excerpt: "" }],
});
function run(name: string, input: Record<string, string>): Promise<any> {
  const tool = tools.find((t) => t.name === name);
  if (!tool) throw new Error(`no tool ${name}`);
  return tool.execute(input);
}

describe("agentTools", () => {
  it("compares two units with the numbers of the game and names the trade", async () => {
    expect(await run("compare_units", { unit_a: "Knight", unit_b: "pikeman" })).toEqual({
      unit_a: { unit: "knight", hp: 100, totalCost: 135, damagePerHit: 10, hitsToKill: 6 },
      unit_b: { unit: "pikeman", hp: 55, totalCost: 60, damagePerHit: 24, hitsToKill: 5 },
      winner: "knight",
      winnerHpLeft: 4,
      caveat: "The winner costs more than it kills, so the loser wins the trade in resources.",
      page: "https://aoe2guide.com/en/units/compare/#knight-vs-pikeman",
    });
  });

  it("gives the two sides of a civ pair rates that add up to 100", async () => {
    const franks = await run("compare_civs", { civ_a: "Franks", civ_b: "Britons" });
    const britons = await run("compare_civs", { civ_a: "britons", civ_b: "franks" });
    expect(franks.archive.winRate + britons.archive.winRate).toBeCloseTo(100);
    expect([franks.archive.result, britons.archive.result]).toEqual(["wins more", "loses more"]);
    expect(franks.page).toBe("https://aoe2guide.com/en/matchups/?a=franks&b=britons");
  });

  it("links a filtered win rate to the same choice in the explorer", async () => {
    const result = await run("civ_win_rate", {
      civ: "Franks",
      map: "Black Forest",
      rating: "1650+",
    });
    expect(result.page).toBe(
      "https://aoe2guide.com/en/explorer/?civ=franks&map=blackforest&elo=cum%3A1650",
    );
    expect(result).toMatchObject({ civ: "franks", map: "Black Forest", rating: "1650+" });
  });

  it("finds an entry by its name in any case", async () => {
    expect(await run("get_entry", { kind: "civ", name: "FRANKS" })).toEqual(FRANKS);
  });

  it.each([
    [
      "compare_civs",
      { civ_a: "Klingons", civ_b: "Franks" },
      /No civ "Klingons"\. Use one of: armenians/,
    ],
    ["compare_civs", { civ_a: "Franks", civ_b: "Franks" }, /two different civs/],
    ["compare_units", { unit_a: "Trebuchet", unit_b: "Knight" }, /No unit "Trebuchet"/],
    ["civ_win_rate", { civ: "Franks", map: "Moon" }, /No map "Moon"\. Use one of: Arabia/],
    ["civ_win_rate", { civ: "Franks", rating: "900" }, /No rating "900"/],
    ["civ_win_rate", { civ: "Franks", update: "1" }, /No update "1"/],
    ["get_entry", { kind: "ship", name: "Galley" }, /No kind "ship"/],
  ])("%s refuses %j and names what exists", async (name, input, message) => {
    await expect(run(name, input as Record<string, string>)).rejects.toThrow(message);
  });
});
