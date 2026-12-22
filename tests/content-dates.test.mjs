import { describe, expect, it } from "vitest";
import { dateFor, hashContent, mergeDates } from "../scripts/lib/content-dates.mjs";

describe("mergeDates", () => {
  it("moves the date of a changed page only, and dates a new page from its sources", () => {
    const previous = {
      "/civs/a/": { hash: "1", date: "2026-01-01" },
      "/civs/b/": { hash: "2", date: "2026-02-02" },
      "/civs/gone/": { hash: "3", date: "2026-03-03" },
    };
    const pages = {
      "/civs/a/": { hash: "1", sources: [] },
      "/civs/b/": { hash: "changed", sources: [] },
      "/civs/c/": { hash: "4", sources: ["c.yaml"] },
    };
    const result = mergeDates(previous, pages, {
      today: "2026-12-23",
      firstDate: () => "2026-07-04",
    });
    expect(result.next).toEqual({
      "/civs/a/": { hash: "1", date: "2026-01-01" },
      "/civs/b/": { hash: "changed", date: "2026-12-23" },
      "/civs/c/": { hash: "4", date: "2026-07-04" },
    });
    expect(result.removed).toEqual(["/civs/gone/"]);
  });
});

describe("hashContent", () => {
  it("does not depend on key order", () => {
    expect(hashContent({ a: 1, b: { c: 2, d: 3 } })).toBe(hashContent({ b: { d: 3, c: 2 }, a: 1 }));
  });
});

describe("dateFor", () => {
  const dates = {
    "/civs/britons/": { date: "2026-05-05" },
    "/tr/learn/walls/": { date: "2026-06-06" },
    "/learn/walls/": { date: "2026-01-01" },
  };
  it.each([
    ["https://aoe2guide.com/en/civs/britons/", "2026-05-05"],
    ["https://aoe2guide.com/tr/civs/britons/", "2026-05-05"],
    ["https://aoe2guide.com/tr/learn/walls/", "2026-06-06"],
    ["https://aoe2guide.com/en/about/", undefined],
  ])("dates %s as %s", (url, date) => {
    expect(dateFor(dates, url)).toBe(date);
  });
});
