// The date bookkeeping behind scripts/content-dates.mjs and the sitemap `lastmod`.

import { createHash } from "node:crypto";

const sortKeys = (_key, value) =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
    : value;

/** Short content hash. Key order does not change it. */
export const hashContent = (content) =>
  createHash("sha256").update(JSON.stringify(content, sortKeys)).digest("hex").slice(0, 16);

/**
 * @param previous {path: {hash, date}} from the last run
 * @param pages {path: {hash, sources}} as the content is now
 * @param today YYYY-MM-DD, the date of a changed page
 * @param firstDate (sources) => YYYY-MM-DD, the date of a page with no entry yet
 * @returns {next, changed, added, removed}
 */
export function mergeDates(previous, pages, { today, firstDate }) {
  const next = {};
  const changed = [];
  const added = [];
  for (const url of Object.keys(pages).sort()) {
    const { hash, sources } = pages[url];
    const old = previous[url];
    if (!old) {
      added.push(url);
      next[url] = { hash, date: firstDate(sources) };
    } else if (old.hash !== hash) {
      changed.push(url);
      next[url] = { hash, date: today };
    } else {
      next[url] = old;
    }
  }
  const removed = Object.keys(previous).filter((url) => !(url in pages));
  return { next, changed, added, removed };
}

/**
 * The date of a sitemap URL. A key with a locale prefix wins over the shared key, because some
 * pages have one source file per language. `undefined` when the page has no known date.
 */
export function dateFor(dates, url) {
  const { pathname } = new URL(url);
  return (dates[pathname] ?? dates[pathname.replace(/^\/(en|tr)\//, "/")])?.date;
}
