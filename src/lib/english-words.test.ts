import { describe, expect, it } from "vitest";
import { englishWords } from "./english-words";

describe("englishWords", () => {
  it("marks the words of the English title and no Turkish word", () => {
    const parts = englishWords("Knight'a karşı Skirmisher", "Skirmisher versus Knight");
    expect(parts.filter((p) => p.english).map((p) => p.text)).toEqual(["Knight", "Skirmisher"]);
    expect(parts.map((p) => p.text).join("")).toBe("Knight'a karşı Skirmisher");
  });

  it("marks build order without an English text", () => {
    const parts = englishWords("49 build order'ın tümü", "");
    expect(parts.filter((p) => p.english).map((p) => p.text)).toEqual(["build", "order"]);
  });
});
