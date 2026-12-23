import { describe, expect, it } from "vitest";
import { matchRank } from "./find-name";

describe("matchRank", () => {
  it.each([
    ["Paladin", "pal", 0],
    ["Paladin", "", 0],
    ["Teutonic Knight", "knight", 1],
    ["Heavy Cavalry Archer", "cav arch", 1],
    ["Crossbowman", "bow", 2],
    ["Knight", "knights", 0],
    ["Crossbowman", "crossbowmen", 0],
    ["Armenians", "armen", 0],
    ["Man-at-Arms", "man at", 0],
    ["Hul'che Javelineers", "hulche", 0],
    ["Şövalye", "sovalye", 0],
    ["İmparatorluk Çağı", "IMPARATORLUK CAGI", 0],
    ["Ağır Mancınık", "mancinik", 1],
    ["Crossbowman", "xbow", 0],
    ["18 Pop Generic Man-at-Arms Rush", "maa", 1],
    ["Knight", "archer", null],
  ])("ranks %s for the letters %j as %s", (text, typed, expected) => {
    expect(matchRank(text, typed)).toBe(expected);
  });
});
