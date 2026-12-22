#!/usr/bin/env node
// Markdown report of one game update: the reference-data at a base git ref against the working tree.
//
// Usage:
//   node scripts/report-game-update.mjs [--base <ref>]          print the report
//   node scripts/report-game-update.mjs --data-changed          print "true" or "false"

import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import yaml from "js-yaml";

// The same offset as in scripts/slice-reference-data.mjs.
const HELP_STRING_OFFSET = 21_000;

export const slugify = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** True when a slice differs in more than its provenance (pin, licence, notes). */
export function dataChanged(base, head) {
  const strip = ({ provenance, source, ...data }) => data;
  return Object.keys(head).some((key) => !isDeepStrictEqual(strip(base[key]), strip(head[key])));
}

function unitName(data, id) {
  const unit = data.units[id];
  const help = data.unitNames[unit.LanguageNameId + HELP_STRING_OFFSET];
  return help?.match(/<b>(.*?)<\/b>/)?.[1] ?? unit.internal_name;
}

// Attacks and Armours are lists of {Class, Amount}. The class is the stable key, not the position.
function flatten(value, prefix, out) {
  if (Array.isArray(value)) {
    for (const item of value) out.set(`${prefix}.class${item.Class}`, item.Amount);
  } else if (value !== null && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      flatten(item, prefix ? `${prefix}.${key}` : key, out);
    }
  } else {
    out.set(prefix, value);
  }
  return out;
}

function fieldChanges(before, after) {
  const a = flatten(before, "", new Map());
  const b = flatten(after, "", new Map());
  const show = (map, key) => (map.has(key) ? String(map.get(key)) : "none");
  return [...new Set([...a.keys(), ...b.keys()])]
    .filter((key) => a.get(key) !== b.get(key))
    .map((key) => `${key}: ${show(a, key)} → ${show(b, key)}`);
}

function techNames(data) {
  const names = new Map();
  for (const [id, name, type] of data.treeNodes) if (type === "Tech") names.set(String(id), name);
  return (id) => names.get(id) ?? data.techs[id].internal_name;
}

/** civ slug → the set of "kind name" entries that the civ can build or research. */
function civNodes(tree) {
  return new Map(
    Object.entries(tree.civs).map(([civ, indexes]) => [
      civ,
      new Set(indexes.map((i) => `${tree.nodes[i].kind} ${tree.nodes[i].name.en}`)),
    ]),
  );
}

const helpLines = (help) =>
  help
    .split(/<br>|\n/)
    .map((line) => line.trim())
    .filter(Boolean);

function strings(value) {
  if (typeof value === "string") return [value];
  if (value === null || typeof value !== "object") return [];
  return Object.values(value).flatMap(strings);
}

function mentions(text, name) {
  const escaped = name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![a-z0-9-])${escaped}s?(?![a-z0-9-])`).test(text);
}

function section(lines, title, items) {
  if (items.length === 0) return;
  lines.push(`## ${title}`, "", ...items, "");
}

/**
 * @param base reference data before: {units, unitNames, techs, treeNodes, civs, civTree}.
 *   `civTree` is null when the base ref has no tree file.
 * @param head reference data after, same shape.
 * @param site {builds: [{slug, data}], civPages: Set, unitPages: Set, civIdMaps: {file: Set}}
 */
export function buildReport(base, head, site) {
  const changedNames = new Set();
  const changedCivs = new Set();

  const unitChanges = [];
  const newUnits = [];
  const goneUnits = Object.keys(base.units)
    .filter((id) => !(id in head.units))
    .map((id) => `- ${unitName(base, id)} (id ${id})`);
  for (const id of Object.keys(head.units)) {
    const name = unitName(head, id);
    if (!(id in base.units)) {
      newUnits.push({ id, name });
      continue;
    }
    const changes = fieldChanges(base.units[id], head.units[id]);
    if (changes.length === 0) continue;
    changedNames.add(name);
    unitChanges.push(`- **${name}** (id ${id}): ${changes.join(", ")}`);
  }

  const techName = techNames(head);
  const techChanges = [];
  const newTechs = [];
  for (const id of Object.keys(head.techs)) {
    if (!(id in base.techs)) {
      newTechs.push(`- ${techName(id)} (id ${id})`);
    } else if (!isDeepStrictEqual(base.techs[id], head.techs[id])) {
      changedNames.add(techName(id));
      techChanges.push(
        `- **${techName(id)}** (id ${id}): ${fieldChanges(base.techs[id], head.techs[id]).join(", ")}`,
      );
    }
  }
  for (const id of Object.keys(base.techs).filter((key) => !(key in head.techs))) {
    techChanges.push(`- removed: ${base.techs[id].internal_name} (id ${id})`);
  }

  const treeChanges = [];
  if (base.civTree) {
    const before = civNodes(base.civTree);
    for (const [civ, nodes] of civNodes(head.civTree)) {
      const old = before.get(civ);
      if (!old) continue;
      const added = [...nodes].filter((n) => !old.has(n));
      const removed = [...old].filter((n) => !nodes.has(n));
      if (added.length === 0 && removed.length === 0) continue;
      changedCivs.add(civ);
      for (const node of [...added, ...removed])
        changedNames.add(node.slice(node.indexOf(" ") + 1));
      const parts = [];
      if (added.length) parts.push(`added ${added.join(", ")}`);
      if (removed.length) parts.push(`removed ${removed.join(", ")}`);
      treeChanges.push(`- **${civ}**: ${parts.join("; ")}`);
    }
  } else {
    treeChanges.push("- NOT COMPARED: the base ref has no `src/data/civ-tech-tree.json`.");
  }

  const bonusChanges = [];
  const newCivs = [];
  for (const [key, civ] of Object.entries(head.civs)) {
    const slug = slugify(key);
    const old = base.civs[key];
    if (!old) {
      newCivs.push(slug);
      changedCivs.add(slug);
      continue;
    }
    const before = helpLines(old.help_en);
    const after = helpLines(civ.help_en);
    const removed = before.filter((line) => !after.includes(line));
    const added = after.filter((line) => !before.includes(line));
    if (removed.length === 0 && added.length === 0) continue;
    changedCivs.add(slug);
    bonusChanges.push(
      `- **${slug}**`,
      ...removed.map((line) => `  - old: ${line}`),
      ...added.map((line) => `  - new: ${line}`),
    );
  }

  const unknown = Object.keys(head.civs)
    .map(slugify)
    .flatMap((slug) =>
      Object.entries(site.civIdMaps)
        .filter(([, known]) => !known.has(slug))
        .map(([file]) => `- WARNING: civ \`${slug}\` has no id in \`${file}\``),
    );

  const recheck = site.builds.flatMap(({ slug, data }) => {
    const text = strings(data).join("\n").toLowerCase();
    const reasons = [
      ...data.civsRecommended.filter((c) => changedCivs.has(c)).map((c) => `civ ${c}`),
      ...[...changedNames].filter((n) => mentions(text, n) || mentions(text, slugify(n))),
    ];
    if (reasons.length === 0) return [];
    const checked = data.checkedPatch ? `checked on ${data.checkedPatch}` : "never checked";
    return [`- \`${slug}\` (${checked}): ${[...new Set(reasons)].join(", ")}`];
  });

  const noPage = [
    ...newCivs.filter((c) => !site.civPages.has(c)).map((c) => `- civ \`${c}\``),
    ...newUnits
      .filter((u) => !site.unitPages.has(slugify(u.name)))
      .map((u) => `- unit \`${slugify(u.name)}\` (id ${u.id})`),
  ];

  const lines = [];
  section(lines, "WARNING: civ ids unknown to src/data", unknown);
  section(
    lines,
    "New civilizations",
    newCivs.map((c) => `- ${c}`),
  );
  section(
    lines,
    "New units",
    newUnits.map((u) => `- ${u.name} (id ${u.id})`),
  );
  section(lines, "Removed units", goneUnits);
  section(lines, "New techs", newTechs);
  section(lines, "Unit stat changes", unitChanges);
  section(lines, "Tech changes (the slice holds names only, not costs)", techChanges);
  section(lines, "Tech tree changes", treeChanges);
  section(lines, "Civilization bonus changes", bonusChanges);
  section(lines, "Build orders to recheck", recheck);
  section(lines, "Pages without content yet", noPage);
  return lines.length ? lines.join("\n") : "No game data changes.\n";
}

const SLICES = {
  units: ["reference-data/aoe2techtree-units.json", "units"],
  unitNames: ["reference-data/aoe2techtree-unit-names.json", "strings"],
  techs: ["reference-data/aoe2techtree-techs.json", "techs"],
  treeNodes: ["reference-data/aoe2techtree-tree-nodes.json", "observations"],
  civs: ["reference-data/aoe2techtree-civs.json", "civs"],
};
const CIV_TREE = "src/data/civ-tech-tree.json";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 ** 2 });
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

function load(read, hasTree) {
  const data = Object.fromEntries(
    Object.entries(SLICES).map(([name, [file, key]]) => [name, read(file)[key]]),
  );
  data.civTree = hasTree ? read(CIV_TREE) : null;
  return data;
}

function loadSite() {
  const entries = (dir) => readdirSync(dir).filter((f) => f.endsWith(".yaml"));
  const slugs = (dir) => new Set(entries(dir).map((f) => path.basename(f, ".yaml")));
  const builds = entries("src/content/build-orders").map((f) => ({
    slug: path.basename(f, ".yaml"),
    data: yaml.load(readFileSync(path.join("src/content/build-orders", f), "utf8")),
  }));
  const idMap = readJson("src/data/civ-id-map.json");
  const relic = readJson("src/data/relic-civ-id-map.json");
  return {
    builds,
    civPages: slugs("src/content/civilizations"),
    unitPages: slugs("src/content/units"),
    civIdMaps: {
      "src/data/civ-id-map.json": new Set(Object.values(idMap)),
      "src/data/relic-civ-id-map.json": new Set(Object.values(relic.map)),
    },
  };
}

function main() {
  const { values } = parseArgs({
    options: {
      base: { type: "string", default: "HEAD" },
      "data-changed": { type: "boolean", default: false },
    },
  });
  const atBase = (file) => JSON.parse(git("show", `${values.base}:${file}`));
  const hasTree = git("ls-tree", "--name-only", values.base, "--", CIV_TREE).trim() !== "";
  const base = load(atBase, hasTree);
  const head = load(readJson, true);
  if (values["data-changed"]) {
    process.stdout.write(`${dataChanged(base, head)}\n`);
    return;
  }
  process.stdout.write(buildReport(base, head, loadSite()));
}

if (import.meta.filename === process.argv[1]) main();
