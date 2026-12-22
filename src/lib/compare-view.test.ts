import { describe, expect, it } from "vitest";
import {
  type CompareCiv,
  type CompareText,
  headline,
  type MatchupData,
  pairOf,
} from "./compare-view";

const data: MatchupData = {
  archive: { from: "2022-08", to: "2026-07" },
  period: { patch: "188329", from: "2026-12-13", to: "2026-12-19" },
  elos: ["<1000", "1000-1199"],
  maps: ["arabia", "arena"],
  pairs: {
    "britons|franks": {
      all: [460, 10000],
      now: [452, 529],
      elo: [0, [440, 900]],
      map: [[1, 520, 300]],
    },
    "aztecs|britons": { now: [600, 200], elo: [0, 0], map: [] },
  },
};
const civ = (name: string) => ({ name }) as CompareCiv;
const text = {
  locale: "en",
  archive: "ARCHIVE",
  current: "WEEK",
  strings: {
    noPair: "no games",
    even: "even: {winner} {rate}",
    ahead: "{winner} over {loser}: {rate} of {games}",
    period: "From {period}.",
    nowPrefix: "In {period}:",
    nowMissing: "Too few in {period}.",
  },
} as unknown as CompareText;

describe("pairOf", () => {
  it("reads a pair from the side of its first civ", () => {
    expect(pairOf(data, "britons", "franks")).toEqual({
      all: [46, 10000],
      now: [45.2, 529],
      elo: [{ label: "1000-1199", rate: [44, 900] }],
      map: [{ key: "arena", rate: [52, 300] }],
    });
  });

  it("turns every rate around for the other civ", () => {
    const pair = pairOf(data, "franks", "britons");
    expect(pair?.all).toEqual([54, 10000]);
    expect(pair?.elo[0].rate).toEqual([56, 900]);
    expect(pair?.map[0].rate).toEqual([48, 300]);
  });

  it("gives nothing for a pair without games", () => {
    expect(pairOf(data, "aztecs", "franks")).toBeNull();
  });
});

describe("headline", () => {
  it("names the civ that is ahead, whichever side it is on", () => {
    const result = headline(civ("Britons"), civ("Franks"), pairOf(data, "britons", "franks"), text);
    expect(result.split).toBe(46);
    expect(result.lead).toBe("Franks over Britons: 54.0% of 10,000");
    expect(result.detail).toBe("From ARCHIVE. In WEEK: Franks over Britons: 54.8% of 529");
  });

  it("says which period it shows when the archive has no games", () => {
    const result = headline(civ("Aztecs"), civ("Britons"), pairOf(data, "aztecs", "britons"), text);
    expect(result.lead).toBe("Aztecs over Britons: 60.0% of 200");
    expect(result.detail).toBe("From WEEK.");
  });

  it("shows no number without games", () => {
    expect(headline(civ("Aztecs"), civ("Franks"), null, text)).toEqual({
      split: 50,
      rateA: "–",
      rateB: "–",
      lead: "no games",
      detail: "",
    });
  });
});
