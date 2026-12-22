import { describe, expect, it } from "vitest";
import { feudalClick } from "./build-times";

describe("feudalClick", () => {
  it.each([
    [18, "8:50", "6:40"],
    [25, "11:45", "9:35"],
  ])("turns the landing with %i villagers at %s into the click at %s", (villagers, time, click) => {
    expect(feudalClick(villagers, time)).toBe(click);
  });

  it("leaves a time alone that is not the landing", () => {
    expect(feudalClick(23, "10:30")).toBeNull();
  });
});
