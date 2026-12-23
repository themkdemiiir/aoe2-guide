import { describe, expect, it } from "vitest";
import { ageUpClick } from "./build-times";

describe("ageUpClick", () => {
  it.each([
    ["feudal", "8:50", "6:40"],
    ["feudal", "10:30", "8:20"],
    ["castle", "14:00", "11:20"],
    ["imperial", "20:05", "16:55"],
  ] as const)("turns the %s landing at %s into the click at %s", (age, landing, click) => {
    expect(ageUpClick(age, landing, ["britons", "malay"])).toBe(click);
  });

  it("counts the faster age-up of a build order for the Malay alone", () => {
    expect(ageUpClick("feudal", "9:13", ["malay"])).toBe("7:55");
  });
});
