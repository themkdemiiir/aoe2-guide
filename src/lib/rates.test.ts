import { describe, expect, it } from "vitest";
import { extentOf, flip, margin, pool, rateRowsHtml, verdict } from "./rates";

describe("verdict", () => {
  it.each([
    [[53, 5000], "ahead"],
    [[45.2, 529], "behind"],
    [[52, 529], "even"],
    [[50, 100000], "even"],
  ] as const)("calls %j %s", (rate, expected) => {
    expect(verdict([rate[0], rate[1]])).toBe(expected);
  });

  it("uses the 95% interval of a proportion", () => {
    expect(margin([50, 2401])).toBeCloseTo(2, 5);
  });
});

describe("pool", () => {
  it("weights every sample by its games", () => {
    expect(
      pool([
        [60, 100],
        [50, 300],
      ]),
    ).toEqual([52.5, 400]);
  });

  it("has no rate without games", () => {
    expect(pool([])).toBeNull();
  });
});

it("flips a rate to the other side of the pair", () => {
  expect(flip([45, 80])).toEqual([55, 80]);
});

describe("rateRowsHtml", () => {
  const options = { locale: "en-US", gamesWord: "games" };

  it("grows the bar of a subject that is ahead to the right, and to the left in a versus list", () => {
    const row = { label: "Arabia", rate: [55, 12000] as [number, number] };
    expect(rateRowsHtml([row], options)).toContain('data-side="a" style="left:50%;width:50.0%"');
    const versus = rateRowsHtml([row], { ...options, versus: true });
    expect(versus).toContain("right:50%;width:50.0%");
    expect(versus).toContain('<span class="rate-value">55.0%</span>');
    expect(versus).toContain('<span class="rate-value" data-behind>45.0%</span>');
  });

  it("marks a rate that is too close to call", () => {
    const html = rateRowsHtml([{ label: "Nomad", rate: [51, 60] }], options);
    expect(html).toContain("data-even");
    expect(html).toContain('<span class="rate-value">51.0%</span>');
  });

  it("escapes names", () => {
    expect(rateRowsHtml([{ label: "<b>", rate: [50, 60] }], options)).not.toContain("<b>&");
  });

  it("keeps a scale of at least five points", () => {
    expect(extentOf([{ label: "x", rate: [50.4, 900] }])).toBe(5);
    expect(extentOf([{ label: "x", rate: [38.2, 900] }])).toBe(12);
  });
});
