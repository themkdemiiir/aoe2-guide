import { describe, expect, it } from "vitest";
import {
  civSlugsIn,
  currentMatchupIssues,
  eloMatchupIssues,
  gameLengthIssues,
} from "../scripts/lib/stats-checks.mjs";

const current = (back) => ({
  minGames: 50,
  civs: { a: { b: [50.79, 63] }, b: { a: back } },
});

describe("currentMatchupIssues", () => {
  it.each([
    [[49.21, 63], []],
    [[49.19, 63], []],
    [
      [49.0, 63],
      ["a vs b: 50.79 + 49 is not 100", "b vs a: 49 + 50.79 is not 100"],
    ],
    [
      [49.21, 64],
      ["a vs b: games 63 and 64 differ", "b vs a: games 64 and 63 differ"],
    ],
  ])("checks the mirror entry %j", (back, issues) => {
    expect(currentMatchupIssues(current(back))).toEqual(issues);
  });

  it("refuses a rate out of range and too few games", () => {
    const doc = { minGames: 50, civs: { a: { b: [101, 10] }, b: { a: [-1, 10] } } };
    expect(currentMatchupIssues(doc)).toEqual([
      "a vs b: winRate 101 out of [0,100]",
      "a vs b: 10 games, below 50",
      "b vs a: winRate -1 out of [0,100]",
      "b vs a: 10 games, below 50",
    ]);
  });
});

describe("eloMatchupIssues", () => {
  it("names the bracket of a missing mirror entry", () => {
    const doc = { eloBuckets: ["all", "<1000"], civs: { a: { b: { "<1000": [60, 40] } } } };
    expect(eloMatchupIssues(doc)).toEqual(["a vs b (<1000): no mirror entry"]);
  });
});

describe("gameLengthIssues", () => {
  it("refuses an unknown bracket, a rate out of range and too few games", () => {
    const doc = {
      minGames: 100,
      brackets: ["5-20"],
      civs: { a: { "5-20": [50, 100] }, b: { "5-20": [101, 99] }, c: { "0-5": [50, 100] } },
    };
    expect(gameLengthIssues(doc)).toEqual([
      "b at 5-20 minutes: winRate 101 out of [0,100]",
      "b at 5-20 minutes: 99 games, below 100",
      "c at 0-5 minutes: unknown bracket",
    ]);
  });
});

describe("civSlugsIn", () => {
  it("finds civ keys, civ and opp values, and pair keys", () => {
    const doc = { civs: { a: { b: [50, 1] } }, maps: [{ civ: "c" }, { opp: "d" }] };
    expect([...civSlugsIn(doc, { pairKeys: true })].sort()).toEqual(["a", "b", "c", "d"]);
  });
});
