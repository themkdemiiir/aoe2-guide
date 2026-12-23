import { describe, expect, it } from "vitest";
import { pageMarkdown } from "../scripts/lib/page-markdown.mjs";

const page = (main, head = "") =>
  `<!doctype html><html lang="en"><head><title>Franks</title><meta name="description" content="A civ."><link rel="canonical" href="https://aoe2guide.com/en/civs/franks/">${head}</head><body><nav>Menu</nav><main>${main}</main><footer><nav>Links</nav><p>Credits.</p></footer></body></html>`;
const bodyOf = (main) =>
  pageMarkdown(page(main), () => undefined)
    .split("\n---\n\n")[1]
    .trim();

describe("pageMarkdown", () => {
  it("starts with the facts of the page and ends with the credits", () => {
    expect(pageMarkdown(page("<h1>Franks</h1>"), () => "2026-12-22")).toBe(
      '---\ntitle: "Franks"\ndescription: "A civ."\nurl: "https://aoe2guide.com/en/civs/franks/"\nlanguage: "en"\nupdated: "2026-12-22"\n---\n\n# Franks\n\n---\n\nCredits.\n',
    );
  });

  it("makes no copy of a page that search engines must not index", () => {
    const head = '<meta name="robots" content="noindex, nofollow">';
    expect(pageMarkdown(page("<h1>Search</h1>", head), () => undefined)).toBeNull();
  });

  it.each([
    [
      "absolute links",
      '<p>Read <a href="/en/builds/">the <b>builds</b></a>.</p>',
      "Read [the **builds**](https://aoe2guide.com/en/builds/).",
    ],
    [
      "a gap between two boxes",
      "<ul><li><span>Knight</span><span>100 HP</span></li></ul>",
      "- Knight 100 HP",
    ],
    [
      "a win-rate row without its bar",
      '<ul><li class="rate-row"><a class="rate-name" href="/en/maps/arabia/">Arabia</a><span class="rate-track" aria-hidden="true"><span class="rate-fill" data-even></span></span><span class="rate-value">51.2%</span><span class="rate-games">8,194 <span>games</span></span></li></ul>',
      "- [Arabia](https://aoe2guide.com/en/maps/arabia/): 51.2%, 8,194 games, ≈ 50%",
    ],
    [
      "a table with a pipe in a cell",
      "<table><thead><tr><th>Unit</th><th>HP</th></tr></thead><tbody><tr><th>A|B</th><td>45</td></tr></tbody></table>",
      "| Unit | HP |\n| --- | --- |\n| A\\|B | 45 |",
    ],
    [
      "the name of an icon",
      '<p>Cost: <span><img src="/f.png" alt="Food">60</span><img src="/k.png" alt=""></p>',
      "Cost: Food 60",
    ],
    [
      "a list of terms",
      '<dl><div><dt>1v1</dt><dd>50.4% <span class="tier">B</span></dd></div><div><dt>Team</dt><dd>50.6%</dd></div></dl>',
      "- **1v1**: 50.4% (tier B)\n- **Team**: 50.6%",
    ],
    [
      "text only, without controls and hidden parts",
      "<div>Text<button>Swap</button><p hidden>No data</p></div><svg><text>x</text></svg><ol><li>One</li></ol>",
      "Text\n\n1. One",
    ],
  ])("writes %s", (_, html, expected) => {
    expect(bodyOf(html)).toBe(expected);
  });
});
