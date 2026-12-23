// astro.config.mjs

import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import icon from "astro-icon";
import pagefind from "astro-pagefind";
import { dateFor } from "./scripts/lib/content-dates.mjs";
import { markdownCopies } from "./scripts/lib/markdown-copies.mjs";
import contentDates from "./src/data/content-dates.json" with { type: "json" };
import { remarkBuildOrderTruncate } from "./src/lib/remark/build-order-truncate.mjs";

export default defineConfig({
  site: "https://aoe2guide.com",
  output: "static",
  // Served URLs are the trailing-slash form (slashless 308s on CF Pages);
  // "always" makes a slashless internal link fail loud in dev instead of
  // silently bouncing through a redirect in production.
  trailingSlash: "always",
  // Prefetch internal links on hover → near-instant navigation (pairs with the
  // ClientRouter view transitions). Hover keeps it conservative on link-dense
  // pages (civs/builds indexes) rather than prefetching everything upfront.
  prefetch: {
    prefetchAll: true,
    defaultStrategy: "hover",
  },
  integrations: [
    mdx(),
    // The root "/" is a language-gate redirect page — a sitemap must not list
    // URLs that redirect. /search/ is noindex (client-only Pagefind box) — a
    // sitemap listing would contradict that.
    sitemap({
      filter: (page) => {
        const p = new URL(page).pathname;
        return p !== "/" && !p.endsWith("/search/");
      },
      // Google uses lastmod only when it is accurate, so it is the date of the last content change
      // (scripts/content-dates.mjs), never the build time. A page with no known date gets none.
      serialize(item) {
        const lastmod = dateFor(contentDates, item.url);
        return lastmod ? { ...item, lastmod } : item;
      },
    }),
    pagefind(),
    markdownCopies((url) => dateFor(contentDates, url)),
    icon({ include: { lucide: ["*"], heroicons: ["*"] } }),
  ],
  markdown: {
    remarkPlugins: [remarkBuildOrderTruncate],
  },
  vite: {
    plugins: [tailwindcss()],
    build: {
      // Prevent Vite from inlining small font subsets as data: URIs — they would
      // be blocked by font-src 'self' in the CSP. Serve all fonts as /_astro/ URLs.
      assetsInlineLimit: 0,
    },
  },
});
