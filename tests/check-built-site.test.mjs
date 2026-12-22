import { describe, expect, it } from "vitest";
import { checkSite, readPage } from "../scripts/check-built-site.mjs";

const SITE = "https://aoe2guide.com";

const page = ({ url, title = url, head = "", body = "" }) =>
  readPage(`<!DOCTYPE html><html lang="en"><head><title>${title}</title>
    <meta name="description" content="About ${title}">
    <link rel="canonical" href="${SITE}${url}">${head}</head>
    <body><main><h1>${title}</h1>${body}</main></body></html>`);

const run = (entries, sitemap = entries.map(([url]) => `${SITE}${url}`)) =>
  checkSite(new Map(entries), new Set(["/a.png"]), sitemap).findings;

describe("checkSite", () => {
  it("accepts two pages that link to each other", () => {
    const body = (to) =>
      `<a href="${to}">x</a><img src="/a.png" alt="" width="1" height="1"><svg><title>i</title></svg>`;
    expect(
      run([
        ["/en/a/", page({ url: "/en/a/", body: body("/en/b/") })],
        ["/en/b/", page({ url: "/en/b/", body: body("/en/a/") })],
      ]),
    ).toEqual({});
  });

  it("reports each kind of fault", () => {
    const faulty = page({
      url: "/en/a/",
      title: "Same",
      head: `<link rel="alternate" hreflang="tr" href="${SITE}/tr/a/">
        <script type="application/ld+json">{oops</script>`,
      body: `<h1>two</h1><a href="/en/b">x</a><a href="/en/none/">x</a><img src="/a.png">`,
    });
    const twin = page({ url: "/en/b/", title: "Same" });
    expect(
      run(
        [
          ["/en/a/", faulty],
          ["/en/b/", twin],
        ],
        [`${SITE}/en/a/`, `${SITE}/en/gone/`],
      ),
    ).toEqual({
      "img without alt, width or height": ["/en/a/: /a.png"],
      "invalid JSON-LD": ["/en/a/"],
      "link without trailing slash": ["/en/a/ → /en/b"],
      "broken internal link": ["/en/a/ → /en/none/"],
      "h1 count is not 1": ["/en/a/: 2"],
      "duplicate title": ['/en/a/ /en/b/: "Same"'],
      "duplicate description": ['/en/a/ /en/b/: "About Same"'],
      "hreflang to a missing page": [`/en/a/: tr ${SITE}/tr/a/`],
      "no other page links to it": ["/en/a/", "/en/b/"],
      "sitemap URL without a page": [`${SITE}/en/gone/`],
      "indexable page missing from the sitemap": ["/en/b/"],
    });
  });
});
