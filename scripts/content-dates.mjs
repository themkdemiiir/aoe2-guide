#!/usr/bin/env node
// Keeps src/data/content-dates.json: for each page, a hash of the content it shows and the date of
// the last change. astro.config.mjs turns the dates into sitemap `lastmod`.
//
// Usage:
//   node scripts/content-dates.mjs                  check, exit 1 when the file is stale
//   node scripts/content-dates.mjs --write          update the file
//   node scripts/content-dates.mjs --file <path>    use another file
//
// Template-only changes do not move a date. The analyzer, about and support pages get none.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import yaml from "js-yaml";
import { hashContent, mergeDates } from "./lib/content-dates.mjs";

const FILE = "src/data/content-dates.json";
const LOCALES = ["en", "tr"];

// scripts/build-matchup-data.mjs writes this file.
const PAIRS = "public/matchup-data.json";

const data = (name) => `src/data/${name}.json`;
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

function loadYaml(type) {
  const dir = `src/content/${type}`;
  return new Map(
    readdirSync(dir)
      .filter((f) => f.endsWith(".yaml"))
      .map((f) => {
        const file = path.join(dir, f);
        return [path.basename(f, ".yaml"), { file, doc: yaml.load(readFileSync(file, "utf8")) }];
      }),
  );
}

// The same fallback as src/lib/content.ts: a missing TR file shows the EN text.
function loadMarkdown(type, locale) {
  const en = `src/content/${type}/en`;
  return readdirSync(en)
    .filter((f) => /\.mdx?$/.test(f))
    .map((f) => {
      const localized = `src/content/${type}/${locale}/${f}`;
      const file = existsSync(localized) ? localized : path.join(en, f);
      return { slug: f.replace(/\.mdx?$/, ""), file, text: readFileSync(file, "utf8") };
    });
}

// The same rules as src/lib/data-maps.ts, which Node cannot import because of its path alias.
const MAP_ALIAS = { scandanavia: "scandinavia", megarandom: "mega_random" };
const MIN_RANKED_CIVS = 10;
const canon = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const mapName = (key) => MAP_ALIAS[key] ?? key;
const mapGames = (map) => map.games["1v1"] + map.games.team;

function mapPages(curated, metaMaps) {
  const best = new Map();
  for (const [key, map] of Object.entries(metaMaps)) {
    const id = canon(mapName(key));
    if (!best.has(id) || mapGames(map) > mapGames(metaMaps[best.get(id)])) best.set(id, key);
  }
  const pages = new Map([...curated.keys()].map((slug) => [slug, best.get(canon(slug))]));
  const curatedIds = new Set([...curated.keys()].map(canon));
  for (const [id, key] of best) {
    const map = metaMaps[key];
    const ranked = Math.max(map["1v1"]?.all?.length ?? 0, map.team?.all?.length ?? 0);
    if (!curatedIds.has(id) && ranked >= MIN_RANKED_CIVS) {
      pages.set(mapName(key).replace(/_/g, "-"), key);
    }
  }
  return pages;
}

function collectPages() {
  const civs = loadYaml("civilizations");
  const units = loadYaml("units");
  const builds = loadYaml("build-orders");
  const maps = loadYaml("maps");
  const glossary = loadYaml("glossary");

  const civMeta = readJson(data("civ-meta"));
  const gameLength = readJson(data("civ-game-length"));
  const mapMeta = readJson(data("map-meta"));
  const pairs = readJson(PAIRS).pairs;
  const combat = readJson(data("unit-combat")).units;
  const unitLines = readJson(data("unit-lines"));
  const counters = readJson(data("counters"));
  const techTree = readJson(data("civ-tech-tree"));
  const { techs } = readJson(data("techs"));

  const pages = {};
  const add = (url, content, sources) => {
    pages[url] = { hash: hashContent(content), sources };
  };
  const files = (collection) => [...collection.values()].map((e) => e.file);
  const civNames = [...civs].map(([slug, e]) => [slug, e.doc.name]);
  const unitNames = [...units].map(([slug, e]) => [slug, e.doc.name, e.doc.role]);
  const buildCards = [...builds].map(([slug, { doc }]) => [
    slug,
    doc.name,
    doc.difficulty,
    doc.targetAge,
    doc.durationMin,
    doc.civsRecommended,
    doc.intro,
  ]);
  const unitContent = (slug) => [units.get(slug)?.doc.name, combat[slug]];
  const pairsOf = (civ) => Object.entries(pairs).filter(([key]) => key.split("|").includes(civ));

  for (const [slug, { file, doc }] of civs) {
    add(
      `/civs/${slug}/`,
      [
        doc,
        civMeta.civs[slug],
        civMeta.period,
        gameLength.civs[slug],
        techTree.civs[slug],
        pairsOf(slug),
      ],
      [file, ...["civ-meta", "civ-game-length", "civ-tech-tree"].map(data), PAIRS],
    );
  }
  for (const [slug, { file, doc }] of units) {
    add(
      `/units/${slug}/`,
      [
        doc,
        combat[slug],
        counters.units[slug],
        unitLines[doc.line]?.map(unitContent),
        civs.get(doc.civ)?.doc.name,
      ],
      [file, ...["unit-combat", "counters", "unit-lines"].map(data)],
    );
  }
  for (const [slug, { file, doc }] of builds) {
    const tiers = doc.civsRecommended.map((civ) => civMeta.civs[civ]?.["1v1"]?.tier);
    add(`/builds/${slug}/`, [doc, tiers], [file, data("civ-meta")]);
  }
  const allMaps = mapPages(maps, mapMeta.maps);
  for (const [slug, key] of allMaps) {
    const entry = maps.get(slug);
    add(
      `/maps/${slug}/`,
      [entry?.doc, mapMeta.maps[key]],
      [...(entry ? [entry.file] : []), data("map-meta")],
    );
  }

  const ranked = Object.entries(civMeta.civs).map(([slug, c]) => [slug, c["1v1"]]);
  add(
    "/",
    [civNames, buildCards, maps.size, ranked.map(([s, one]) => [s, one?.winRate, one?.tier])],
    [...files(civs), ...files(builds), data("civ-meta")],
  );
  add(
    "/civs/",
    [
      civNames,
      ranked.map(([s, one]) => [s, one?.winRate, one?.games]),
      civMeta.appearances,
      civMeta.patches[0],
    ],
    [...files(civs), data("civ-meta")],
  );
  add("/units/", [unitNames, unitLines], [...files(units), data("unit-lines")]);
  add("/units/compare/", [unitNames, combat], [...files(units), data("unit-combat")]);
  add("/techs/", [civNames, techs], [data("techs")]);
  add("/builds/", buildCards, files(builds));
  add(
    "/maps/",
    [[...maps].map(([slug, e]) => [slug, e.doc.name, e.doc.type]), [...allMaps.keys()].sort()],
    [...files(maps), data("map-meta")],
  );
  add(
    "/glossary/",
    [...glossary.values()].map((e) => e.doc),
    files(glossary),
  );
  add("/counters/", [counters, unitNames, combat], [data("counters"), data("unit-combat")]);
  add(
    "/matchups/",
    [civNames, unitNames, pairs, civMeta.civs, techTree, combat],
    [PAIRS, ...["civ-meta", "civ-tech-tree", "unit-combat"].map(data)],
  );
  add("/explorer/", [civNames, readJson("public/civ-cube.json")], ["public/civ-cube.json"]);

  for (const locale of LOCALES) {
    for (const [type, section] of [
      ["beginner", "learn"],
      ["articles", "blog"],
    ]) {
      const entries = loadMarkdown(type, locale);
      for (const { slug, file, text } of entries) {
        add(`/${locale}/${section}/${slug}/`, text, [file]);
      }
      // The index shows frontmatter only.
      add(
        `/${locale}/${section}/`,
        entries.map(({ slug, text }) => [slug, yaml.load(text.split(/^---$/m)[1])]),
        entries.map((e) => e.file),
      );
    }
  }
  return pages;
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

/** Today for a modified or untracked source, else the date of the newest commit of the sources. */
function firstDate(today) {
  return (sources) => {
    if (git("status", "--porcelain", "--", ...sources)) return today;
    const date = git("log", "-1", "--format=%cs", "--", ...sources);
    if (!date) throw new Error(`no git history for ${sources.join(", ")}`);
    return date;
  };
}

const { values } = parseArgs({
  options: {
    write: { type: "boolean", default: false },
    file: { type: "string", default: FILE },
  },
});
const today = new Date().toISOString().slice(0, 10);
// A new --file starts empty. The committed file must exist, because astro.config.mjs imports it.
const previous = values.file !== FILE && !existsSync(values.file) ? {} : readJson(values.file);
const result = mergeDates(previous, collectPages(), { today, firstDate: firstDate(today) });
const stale = [
  ...result.changed.map((url) => `changed ${url}`),
  ...result.added.map((url) => `new     ${url}`),
  ...result.removed.map((url) => `removed ${url}`),
];

if (values.write) {
  writeFileSync(values.file, `${JSON.stringify(result.next, null, 2)}\n`);
  process.stdout.write(`content-dates: wrote ${values.file} (${stale.length} updates)\n`);
} else if (stale.length) {
  process.stderr.write(`${stale.join("\n")}\n`);
  process.stderr.write(
    `content-dates: ${stale.length} stale entries. Run: node scripts/content-dates.mjs --write\n`,
  );
  process.exit(1);
} else {
  process.stdout.write("content-dates: up to date\n");
}
