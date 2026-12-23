import { describe, expect, it } from "vitest";
import { type HistoryText, type UpdatePoint, updateHistoryHtml } from "./update-history";

const text: HistoryText = {
  locale: "en-US",
  gamesWord: "games",
  updateName: "Update {patch}",
  updateNames: "Updates {from} to {to}",
  update: "Update",
  released: "Released",
  winRate: "Win rate",
  numbers: "Show the numbers",
  gap: "Striped: no games.",
};
const point = (
  patch: string,
  released: string,
  winRate: number,
  { afterGap = false, games = 10_000 } = {},
): UpdatePoint => ({ patch, released, rate: [winRate, games], afterGap });
const polylines = (html: string) =>
  [...html.matchAll(/<polyline points="([^"]+)"/g)].map((m) => m[1].split(" ").length);

describe("updateHistoryHtml", () => {
  it("breaks the line at a period without games and says so", () => {
    const html = updateHistoryHtml(
      [
        point("1", "2025-04-10", 52),
        point("2", "2025-12-02", 51),
        point("3", "2026-06-02", 48, { afterGap: true }),
      ],
      text,
    );
    expect(polylines(html)).toEqual([2, 1]);
    // Four slots: three updates and the empty period in the third.
    expect(html).toContain('<span class="history-gap" style="left:50.00%;width:25.00%">');
    expect(html).toContain("Striped: no games.");
  });

  it("draws no gap before the first update of a young civ", () => {
    const html = updateHistoryHtml([point("3", "2026-06-02", 48, { afterGap: true })], text);
    expect(html).not.toContain("history-gap");
    expect(html).not.toContain("Striped: no games.");
  });

  it("puts 50% in the middle and keeps the whole 95% band on the scale", () => {
    const html = updateHistoryHtml([point("1", "2025-04-10", 53)], text);
    // 53% with a margin of 0.98 fits a scale of 46% to 54%: (54 - 53) / 8.
    expect(html).toContain('<span class="history-dot" style="top:12.50%">');
    expect(html).toContain('data-even style="top:50.00%"><span>50%</span>');
  });

  it("lists every update with date, rate and games", () => {
    const html = updateHistoryHtml([point("125283", "2024-10-15", 49.94)], text);
    expect(html).toContain(
      '<tr><th scope="row">125283</th><td>Oct 15, 2024</td><td class="num">49.9%</td><td class="num">10,000</td></tr>',
    );
  });

  it("joins updates with few games into one dot and still lists each one", () => {
    const html = updateHistoryHtml(
      [
        point("10", "2026-06-02", 52),
        point("11", "2026-06-09", 40, { games: 100 }),
        point("12", "2026-06-16", 60, { games: 300 }),
      ],
      text,
    );
    expect(html.match(/history-dot/g)).toHaveLength(1);
    // (52 × 10000 + 40 × 100 + 60 × 300) / 10400 = 52.1
    expect(html).toContain(
      "<b>52.1%</b> Updates 10 to 12<br>Jun 2, 2026 – Jun 16, 2026, 10,400 games",
    );
    expect(html.match(/<th scope="row">/g)).toHaveLength(3);
  });
});
