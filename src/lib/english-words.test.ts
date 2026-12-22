import { describe, expect, it } from "vitest";
import { englishWords } from "./english-words";

describe("englishWords", () => {
  it("marks the words of the English title and no Turkish word", () => {
    const parts = englishWords("Knight'a karşı Skirmisher", "Skirmisher versus Knight");
    expect(parts.filter((p) => p.english).map((p) => p.text)).toEqual(["Knight", "Skirmisher"]);
    expect(parts.map((p) => p.text).join("")).toBe("Knight'a karşı Skirmisher");
  });
});
