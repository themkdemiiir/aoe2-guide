#!/usr/bin/env node
// Search checks on a built site. Usage: node scripts/check-built-site.mjs <dist directory>
// Exit 1 on any finding. The list of thin pages is information only.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ORIGIN = "https://aoe2guide.com";
const MAX_HTML_BYTES = 2 * 1024 * 1024;
const THIN_PAGES = 15;
const SHOWN_PER_CHECK = 20;

// The HTML parser (parse5 behind a hast tree) is a dependency of Astro's Markdown package, not of
// this repo, so resolve it along that chain.
let resolver = createRequire(import.meta.url);
for (const name of ["astro/package.json", "@astrojs/markdown-remark"]) {
  resolver = createRequire(resolver.resolve(name));
}
const { fromHtml } = await import(pathToFileURL(resolver.resolve("hast-util-from-html")));

const textOf = (node) =>
  node.type === "text" ? node.value : (node.children ?? []).map(textOf).join(" ");

/** The facts of one HTML page that the checks need. */
export function readPage(html) {
  const page = {
    bytes: Buffer.byteLength(html),
    lang: undefined,
    title: "",
    description: "",
    noindex: false,
    redirect: false,
    canonical: undefined,
    alternates: [],
    h1: 0,
    links: [],
    badImages: [],
    badJsonLd: 0,
    words: 0,
  };
  const visit = (node, inSvg) => {
    const p = node.properties;
    if (node.tagName === "html") page.lang = p.lang;
    // An <svg> has its own <title>.
    if (node.tagName === "title" && !inSvg) page.title = textOf(node).trim();
    if (node.tagName === "meta") {
      if (p.name === "description") page.description = String(p.content).trim();
      if (p.name === "robots" && String(p.content).includes("noindex")) page.noindex = true;
      if (p.httpEquiv?.includes("refresh")) page.redirect = true;
    }
    if (node.tagName === "link") {
      if (p.rel?.includes("canonical")) page.canonical = p.href;
      if (p.rel?.includes("alternate") && p.hrefLang) {
        page.alternates.push({ lang: p.hrefLang, href: p.href });
      }
    }
    if (node.tagName === "h1") page.h1 += 1;
    if (node.tagName === "a" && p.href !== undefined) page.links.push(p.href);
    if (node.tagName === "img") {
      if (p.alt === undefined || p.width === undefined || p.height === undefined) {
        page.badImages.push(String(p.src));
      }
    }
    if (node.tagName === "script" && p.type === "application/ld+json") {
      try {
        JSON.parse(textOf(node));
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        page.badJsonLd += 1;
      }
    }
    if (node.tagName === "main") page.words = countWords(node);
    for (const child of node.children ?? []) visit(child, inSvg || node.tagName === "svg");
  };
  const tree = fromHtml(html);
  for (const child of tree.children) if (child.type === "element") visit(child, false);
  return page;
}

function countWords(node) {
  const visible = (n) => {
    if (n.type === "text") return n.value;
    if (n.tagName === "script" || n.tagName === "style") return "";
    return (n.children ?? []).map(visible).join(" ");
  };
  return visible(node).split(/\s+/).filter(Boolean).length;
}

/**
 * @param pages Map of URL path ("/en/civs/") to readPage() result
 * @param assets Set of URL paths of the other files in dist
 * @param sitemap list of absolute URLs
 * @returns {findings: {check: [message]}, thin: [{url, words}]}
 */
export function checkSite(pages, assets, sitemap) {
  const findings = {};
  const fail = (check, message) => {
    findings[check] ??= [];
    findings[check].push(message);
  };
  const indexable = [...pages].filter(([, p]) => !p.noindex && !p.redirect);
  const linked = new Set();
  const internalPath = (href, from) => {
    const url = new URL(href, `${ORIGIN}${from}`);
    return url.origin === ORIGIN ? url.pathname : undefined;
  };

  for (const [url, page] of pages) {
    if (page.bytes > MAX_HTML_BYTES) fail("HTML over 2 MB", `${url}: ${page.bytes} bytes`);
    for (const src of page.badImages) fail("img without alt, width or height", `${url}: ${src}`);
    if (page.badJsonLd) fail("invalid JSON-LD", url);
    for (const href of page.links) {
      const target = internalPath(href, url);
      if (target === undefined) continue;
      if (target !== url) linked.add(target);
      if (pages.has(target) || assets.has(target)) continue;
      if (pages.has(`${target}/`)) fail("link without trailing slash", `${url} → ${href}`);
      else fail("broken internal link", `${url} → ${href}`);
    }
    if (page.redirect) continue;
    if (!page.title) fail("no title", url);
    if (!page.description && !page.noindex) fail("no description", url);
    if (page.h1 !== 1) fail("h1 count is not 1", `${url}: ${page.h1}`);
  }

  for (const field of ["title", "description"]) {
    const seen = new Map();
    for (const [url, page] of indexable) {
      if (!page[field]) continue;
      const key = `${page.lang}\n${page[field]}`;
      seen.set(key, [...(seen.get(key) ?? []), url]);
    }
    for (const [key, urls] of seen) {
      if (urls.length > 1) {
        fail(`duplicate ${field}`, `${urls.join(" ")}: "${key.split("\n")[1]}"`);
      }
    }
  }

  for (const [url, page] of indexable) {
    if (page.canonical !== `${ORIGIN}${url}`) {
      fail("canonical is missing, relative or not self", `${url}: ${page.canonical ?? "none"}`);
    }
    for (const { lang, href } of page.alternates) {
      const other = URL.canParse(href) ? pages.get(new URL(href).pathname) : undefined;
      if (!other) fail("hreflang to a missing page", `${url}: ${lang} ${href}`);
      // x-default names the fallback and needs no link back.
      else if (
        lang !== "x-default" &&
        !other.alternates.some((a) => a.href === `${ORIGIN}${url}`)
      ) {
        fail("hreflang not reciprocal", `${url}: ${lang} ${href} does not link back`);
      }
    }
    if (!linked.has(url)) fail("no other page links to it", url);
  }

  const listed = new Set();
  for (const loc of sitemap) {
    const url = new URL(loc).pathname;
    listed.add(url);
    const page = pages.get(url);
    if (!page) fail("sitemap URL without a page", loc);
    else if (page.noindex) fail("sitemap URL with noindex", loc);
  }
  for (const [url] of indexable) {
    if (!listed.has(url)) fail("indexable page missing from the sitemap", url);
  }

  const thin = indexable
    .map(([url, page]) => ({ url, words: page.words }))
    .sort((a, b) => a.words - b.words)
    .slice(0, THIN_PAGES);
  return { findings, thin };
}

function sitemapUrls(dist) {
  const locs = (file) => {
    const found = [];
    const walk = (node) => {
      if (node.tagName === "loc") found.push(textOf(node).trim());
      for (const child of node.children ?? []) walk(child);
    };
    walk(fromHtml(readFileSync(path.join(dist, file), "utf8"), { fragment: true }));
    return found;
  };
  return locs("sitemap-index.xml").flatMap((url) => locs(new URL(url).pathname));
}

function main(dist) {
  if (!dist || !existsSync(path.join(dist, "index.html"))) {
    throw new Error(`not a built site: ${dist ?? "no directory given"}`);
  }
  const pages = new Map();
  const assets = new Set();
  for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    const url = `/${path.relative(dist, file).split(path.sep).join("/")}`;
    if (url.endsWith(".html") && !url.startsWith("/pagefind/")) {
      pages.set(url.replace(/\/index\.html$/, "/"), readPage(readFileSync(file, "utf8")));
    } else {
      assets.add(url);
    }
  }
  const { findings, thin } = checkSite(pages, assets, sitemapUrls(dist));

  const out = [`${pages.size} pages in ${dist}`, ""];
  let total = 0;
  for (const [check, messages] of Object.entries(findings)) {
    total += messages.length;
    out.push(`${check} (${messages.length})`);
    out.push(...messages.slice(0, SHOWN_PER_CHECK).map((m) => `  ${m}`));
    if (messages.length > SHOWN_PER_CHECK) {
      out.push(`  and ${messages.length - SHOWN_PER_CHECK} more`);
    }
    out.push("");
  }
  out.push("Indexable pages with the fewest words in <main> (information):");
  out.push(...thin.map((t) => `  ${String(t.words).padStart(5)}  ${t.url}`));
  out.push("", `${total} findings`);
  process.stdout.write(`${out.join("\n")}\n`);
  if (total) process.exitCode = 1;
}

if (import.meta.filename === process.argv[1]) main(process.argv[2]);
