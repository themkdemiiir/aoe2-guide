#!/usr/bin/env node

// scripts/slice-reference-data.mjs
//
// Cuts the committed reference-data/aoe2techtree-* slices from SiegeEngineers/aoe2techtree at one
// commit. pipeline/crates/refdata compiles those slices in.
//
// Usage:
//   pnpm data:slice           # re-slice at the current pin
//   pnpm data:slice <sha>     # move the pin to <sha> (full 40 characters), then re-slice
//
// After a slice, run `pnpm assets:sync && pnpm build:refdata`.

import { execFileSync } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { repairStrings } from "./lib/turkish-errors.mjs";

const REPO = "SiegeEngineers/aoe2techtree";
const LICENSE = "MIT code / MS Game Content Usage Rules assets";
// The offset from a unit's LanguageNameId to its "Create <b>Name</b>" help string.
const HELP_STRING_OFFSET = 21_000;
const SOURCES_PIN_FILE = "scripts/lib/aoe2-sources.mjs";
// Every other committed file that repeats the pin as a literal.
const PIN_COPIES = ["pipeline/crates/refdata/src/lib.rs", "docs/SOURCES.md"];
const OUT = "reference-data";
const TMP = path.resolve(".cache/aoe2tt-slice");

async function readPin() {
  const text = await readFile(SOURCES_PIN_FILE, "utf8");
  const match = text.match(/AOE2TT_SHA \|\| "([0-9a-f]{40})"/);
  if (!match) throw new Error(`no aoe2techtree pin found in ${SOURCES_PIN_FILE}`);
  return match[1];
}

async function movePin(from, to) {
  for (const file of [SOURCES_PIN_FILE, ...PIN_COPIES]) {
    const text = await readFile(file, "utf8");
    if (!text.includes(from)) throw new Error(`${file} does not hold the pin ${from}`);
    await writeFile(file, text.replaceAll(from, to));
  }
}

async function download(sha) {
  await rm(TMP, { recursive: true, force: true });
  const tree = path.join(TMP, "tree");
  await mkdir(tree, { recursive: true });
  const url = `https://codeload.github.com/${REPO}/tar.gz/${sha}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetch ${url}: ${res.status}`);
  const tarball = path.join(TMP, "src.tar.gz");
  await pipeline(res.body, createWriteStream(tarball));
  execFileSync("tar", ["xzf", tarball, "-C", tree, "--strip-components=1"]);
  return tree;
}

const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));

async function readTrees(dir) {
  const files = (await readdir(dir)).filter((f) => f.endsWith(".json")).sort();
  if (files.length === 0) throw new Error(`no tree files in ${dir}`);
  return Promise.all(
    files.map(async (f) => ({
      civ: path.basename(f, ".json").toLowerCase(),
      ...(await readJson(path.join(dir, f))),
    })),
  );
}

function sliceCivs(data, en, tr) {
  return Object.fromEntries(
    Object.entries(data.civs).map(([key, civ]) => {
      const help_en = en[civ.help_string_id];
      const help_tr = tr[civ.help_string_id];
      if (civ.era !== "base") throw new Error(`civ ${key} has unexpected era ${civ.era}`);
      if (!help_en || !help_tr) throw new Error(`civ ${key} has no EN or TR help string`);
      const { internal_name, help_string_id } = civ;
      return [key, { internal_name, help_string_id, help_en, help_tr }];
    }),
  );
}

// Game objects without a help string are not nameable units, so they get no entry.
function sliceUnitNames(units, strings) {
  const ids = Object.values(units).map((u) => u.LanguageNameId + HELP_STRING_OFFSET);
  return Object.fromEntries(ids.filter((id) => id in strings).map((id) => [id, strings[id]]));
}

// [node_id, name, use_type], one row per distinct triple across the base-game trees.
function sliceTreeNodes(trees) {
  const rows = new Map();
  for (const item of trees.flatMap((t) => t.units_techs)) {
    if (item.node_status === "NotAvailable") continue;
    if (item.use_type !== "Unit" && item.use_type !== "Tech") continue;
    const row = [item.node_id, item.name, item.use_type];
    rows.set(JSON.stringify(row), row);
  }
  return [...rows.values()].sort((a, b) => a[0] - b[0] || b[2].localeCompare(a[2]));
}

// [unit_id, building, grid_row, civ_count] from every "Unit_<id>_<building>" grid cell.
function sliceUnitTree(trees) {
  const counts = new Map();
  for (const building of trees.flatMap((t) => t.buildings)) {
    for (const [row, cells] of (building.grid ?? []).entries()) {
      for (const cell of cells) {
        const unit = cell?.match(/^Unit_(\d+)_/);
        if (!unit) continue;
        const key = JSON.stringify([Number(unit[1]), building.name, row]);
        counts.set(key, counts.has(key) ? counts.get(key) + 1 : 1);
      }
    }
  }
  return [...counts]
    .map(([key, count]) => [...JSON.parse(key), count])
    .sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]) || a[2] - b[2]);
}

// The order is load-bearing: pipeline/crates/refdata/src/icon_map.rs keeps the first item of a slug.
function sliceIconItems(trees) {
  return trees
    .flatMap((t) => [...t.buildings, ...t.units_techs])
    .filter(
      (i) => i.name && i.use_type && i.picture_index != null && i.node_status !== "NotAvailable",
    )
    .map((i) => [i.name, i.use_type, i.picture_index]);
}

// What each civ can build and research. A node that only one civ has is a unique unit or tech, and
// the civ pages list those from another source.
function sliceCivTree(trees, tr) {
  const nodes = new Map();
  const civs = trees.map(({ civ, units_techs }) => {
    const keys = new Set();
    for (const item of units_techs) {
      if (item.use_type !== "Unit" && item.use_type !== "Tech") continue;
      if (item.node_status === "NotAvailable") continue;
      const nameTr = tr[item.name_string_id];
      if (!nameTr) throw new Error(`${item.name} (${item.name_string_id}) has no TR name`);
      const key = `${item.use_type}:${item.node_id}`;
      const kind = item.use_type.toLowerCase();
      const name = {
        en: item.name.replace(" (Packed)", ""),
        tr: nameTr
          .replace(/<br>\s*/g, " ")
          .replace(/\s+/g, " ")
          .trim(),
      };
      nodes.set(key, { kind, age: item.age_id, building: item.building_id, name });
      keys.add(key);
    }
    return [civ, keys];
  });
  const shared = [...nodes.keys()]
    .filter((key) => civs.filter(([, keys]) => keys.has(key)).length > 1)
    .sort((a, b) => {
      const [x, y] = [nodes.get(a), nodes.get(b)];
      return y.kind.localeCompare(x.kind) || x.building - y.building || x.age - y.age;
    });
  return {
    nodes: shared.map((key) => nodes.get(key)),
    civs: Object.fromEntries(
      civs.map(([civ, keys]) => [civ, shared.flatMap((key, i) => (keys.has(key) ? [i] : []))]),
    ),
  };
}

// Errors in the Turkish strings of the game. The English text of the same id gives the right one.
const TR_ERRORS = [
  ["AAkıncılarakarşı", "Akıncılara karşı"],
  ["ve Akıncılarakarşı", "ve Akıncılara karşı"],
  ["AAkıncılara1 menzil", "Akıncılara +1 menzil"],
  ["türlerine 2 saldırı", "türlerine +2 saldırı"],
  ["mezilli Savaş Gemileri", "menzilli Savaş Gemileri"],
  ["Balıkçı Gemileri +10 daha hızlı", "Balıkçı Gemileri %10 daha hızlı"],
  ["+5 saldır alırlar", "+5 saldırı kazanır"],
  ["Nöbetçi Kuleleri, daha kuvvetli", "Nöbetçi Kulelerini, daha kuvvetli"],
  ["Donjonlar + 3 saldırı", "Donjonlar +3 saldırı"],
  ["Savaş Gemilerini, Hızlı Ateş Gemilerini ve Hulk", "Savaş Gemilerini, Ateş Gemilerini ve Hulk"],
  [
    "Macar Huszarlarının altın ücretine yiyecek bedeli eklenir",
    "Macar Huszarlarının altın maliyeti ek yiyecek maliyetiyle değiştirilir",
  ],
  // "Hurda" is scrap. The Hulk is a type of ship.
  ["Süvariler ve Hurda Gemiler", "Süvariler ve Hulk türleri"],
  ['"Hurda"', '"Hulk"'],
  ["Hurda Savaş Gemisi", "Hulk Savaş Gemisi"],
  // "Delici" is the word for pierce damage. Pass through damage is another kind.
  ["Avcı Erleri delici hasar verir", "Akıncılar delip geçen hasar verir"],
  ["Gözcü Kulesi türleri delici hasar verir", "Gözcü Kulesi türleri delip geçen hasar verir"],
  // The English text gives a radius, not a diameter.
  ["7 kare çapında bir dairedeki", "7 kare yarıçapındaki"],
  ["Kuşatma İşleri Birimlerinin", "Kuşatma Atölyesi Birimlerinin"],
  ["Savaşçı Rahiplerin iyileşme hızını", "Savaşçı Rahiplerin iyileştirme hızını"],
  ["Sayaç- ağırlık", "Karşı Ağırlık"],
  ["üslerindeki düşmanlara", "diplerindeki düşmanlara"],
  ["Süvariler, okçulara karşı", "Süvariler, Menzilli Askerlere karşı"],
];

// The Turkish strings hold line breaks for the tree picture.
const oneLine = (name) => name.replace(/\s*<br>\s*/g, " ").trim();

// The Monk comes from the Monastery, and from the Fortified Church for one civ only.
function mostCommon(ids) {
  const count = (id) => ids.filter((other) => other === id).length;
  return ids.reduce((best, id) => (count(id) > count(best) ? id : best));
}

// The combat numbers of every unit in a tree, for the unit comparison and the unit pages. `attack` and
// `armor` map a class of reference-data/aoe2techtree-armor-classes.tsv to its amount.
function sliceUnitCombat(trees, units, tr) {
  const out = new Map();
  for (const { civ, units_techs } of trees) {
    for (const item of units_techs) {
      if (item.use_type !== "Unit" || item.node_status === "NotAvailable") continue;
      const name = item.name.replace(" (Packed)", "");
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const unit = units[item.node_id];
      if (!unit) throw new Error(`data.json has no unit ${item.node_id} (${name})`);
      const byClass = (list) => Object.fromEntries(list.map((e) => [e.Class, e.Amount]));
      const combat = {
        hp: unit.HP,
        reload: unit.ReloadTime,
        speed: unit.Speed,
        range: unit.Range,
        ...(unit.MinRange > 0 && { minRange: unit.MinRange }),
        cost: Object.fromEntries(Object.entries(unit.Cost).map(([k, v]) => [k.toLowerCase(), v])),
        attack: byClass(unit.Attacks),
        armor: byClass(unit.Armours),
      };
      const known = out.get(slug);
      if (known) {
        // A second id is the same unit from another building, such as the Huskarl of the Barracks or
        // the free Kipchak of Cuman Mercenaries. The lowest id is the one from its own building.
        if (item.node_id < known.id) {
          Object.assign(known, { id: item.node_id, ages: [], buildings: [], combat });
        }
        if (item.node_id === known.id) {
          known.ages.push(item.age_id);
          known.buildings.push(item.building_id);
        }
        if (!known.civs.includes(civ)) known.civs.push(civ);
        continue;
      }
      const nameTr = oneLine(tr[item.name_string_id]);
      out.set(slug, {
        id: item.node_id,
        name: { en: name, tr: nameTr },
        ages: [item.age_id],
        buildings: [item.building_id],
        combat,
        civs: [civ],
      });
    }
  }
  return Object.fromEntries(
    [...out]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([slug, { combat, ages, buildings, ...unit }]) => [
        slug,
        // A civ bonus can move a unit to an earlier age, such as the Pikeman of the Armenians.
        { ...unit, age: mostCommon(ages), building: mostCommon(buildings), ...combat },
      ]),
  );
}

// The description of a technology in the game starts with a line such as "Research <b>Loom</b>
// (<cost>)<br>". The effect stands after that line, and some Turkish effects stand in brackets.
function techEffect(description) {
  const [, effect] = description.match(/<br>\s*([\s\S]+)$/) ?? [];
  if (!effect) throw new Error(`no effect in "${description}"`);
  const text = effect
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .replace(/ (?=[.,;])/g, "")
    .trim()
    .replace(/^\((.+)\)$/, "$1");
  return text.endsWith(".") ? text : `${text}.`;
}

/** The effect text of a technology has the id of its name text plus this number. */
const TECH_EFFECT_OFFSET = 21000;

// Each technology with its cost, its effect and the civs that can research it.
function sliceTechs(trees, techs, en, tr) {
  const out = new Map();
  for (const { civ, units_techs } of trees) {
    for (const item of units_techs) {
      if (item.use_type !== "Tech" || item.node_status === "NotAvailable") continue;
      // The slug rule of the technology pictures in src/data/icon-map.json.
      const slug = item.name
        .toLowerCase()
        .replace(/[^a-z0-9 -]/g, "")
        .replace(/ +/g, "-");
      const tech = techs[item.node_id];
      if (!tech) throw new Error(`data.json has no technology ${item.node_id} (${item.name})`);
      const known = out.get(slug) ?? {
        id: item.node_id,
        ages: [],
        buildings: [],
        civs: [],
        tech,
        item,
      };
      if (known.id !== item.node_id) throw new Error(`two technologies have the name ${item.name}`);
      known.ages.push(item.age_id);
      known.buildings.push(item.building_id);
      if (!known.civs.includes(civ)) known.civs.push(civ);
      out.set(slug, known);
    }
  }
  return Object.fromEntries(
    [...out]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([slug, { ages, buildings, civs, tech, item }]) => {
        const effectId = tech.LanguageNameId + TECH_EFFECT_OFFSET;
        return [
          slug,
          {
            name: { en: item.name, tr: oneLine(tr[item.name_string_id]) },
            effect: { en: techEffect(en[effectId]), tr: techEffect(tr[effectId]) },
            // A civ bonus can move a technology to an earlier age or to another building.
            age: mostCommon(ages),
            building: mostCommon(buildings),
            cost: Object.fromEntries(
              Object.entries(tech.Cost)
                .filter(([, amount]) => amount > 0)
                .map(([k, v]) => [k.toLowerCase(), v]),
            ),
            seconds: tech.ResearchTime,
            civs: civs.sort(),
          },
        ];
      }),
  );
}

// The names of the buildings of `entries`, which are units or technologies.
function sliceBuildingNames(trees, entries, tr) {
  const names = new Map(
    trees
      .flatMap((t) => t.buildings)
      .map((b) => [b.node_id, { en: b.name, tr: oneLine(tr[b.name_string_id]) }]),
  );
  const wanted = new Set(Object.values(entries).map((e) => e.building));
  return Object.fromEntries(
    [...wanted].map((id) => {
      const name = names.get(id);
      if (!name?.tr) throw new Error(`building ${id} has no name`);
      return [id, name];
    }),
  );
}

async function sliceArmorClasses(tree, sha) {
  const js = await readFile(path.join(tree, "js/techtree.js"), "utf8");
  const block = js.match(/const attackAndArmorClasses = \{([\s\S]*?)\};/);
  if (!block) throw new Error("js/techtree.js has no attackAndArmorClasses table");
  const rows = [...block[1].matchAll(/(\d+):\s*'(.*)',?$/gm)].map(
    ([, id, label]) => `${id}\t${label.replace(/<[^>]+>/g, "")}`,
  );
  const file = `${OUT}/aoe2techtree-armor-classes.tsv`;
  const header = (await readFile(file, "utf8"))
    .split("\n")
    .filter((line) => line.startsWith("#"))
    .join("\n")
    .replace(/[0-9a-f]{40}/, sha);
  await writeFile(file, `${header}\n${rows.join("\n")}\n`);
}

// The existing provenance block stays. Only the pin and the civ counts move.
async function writeSlice(name, sha, key, value, { civCount, indent }) {
  const file = `${OUT}/aoe2techtree-${name}.json`;
  const { provenance } = await readJson(file);
  const next = {
    ...provenance,
    sha,
    license: LICENSE,
    file: provenance.file.replace(/\d+ base-game/, `${civCount} base-game`),
    note: provenance.note.replace(
      /\b\d+ (base-game|civ files|real civs)|across all \d+ civs/g,
      (m) => m.replace(/\d+/, String(civCount)),
    ),
  };
  await writeFile(file, `${JSON.stringify({ provenance: next, [key]: value }, null, indent)}\n`);
}

async function run() {
  const pinned = await readPin();
  const sha = process.argv[2] ?? pinned;
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`not a full commit SHA: ${sha}`);

  const tree = await download(sha);
  const { civs, data } = await readJson(path.join(tree, "data/data.json"));
  const en = await readJson(path.join(tree, "data/locales/en/strings.json"));
  const tr = repairStrings(
    await readJson(path.join(tree, "data/locales/tr/strings.json")),
    TR_ERRORS,
  );
  const base = await readTrees(path.join(tree, "data/trees"));
  const chronicles = await readTrees(path.join(tree, "chronicles/data/trees"));
  const civCount = Object.keys(civs).length;
  if (base.length !== civCount) {
    throw new Error(`${civCount} civs in data.json but ${base.length} tree files`);
  }

  const compact = { civCount };
  const pretty = { civCount, indent: 2 };
  const techs = Object.fromEntries(
    Object.entries(data.Tech).map(([id, t]) => [id, { ID: t.ID, internal_name: t.internal_name }]),
  );
  await writeSlice("units", sha, "units", data.Unit, compact);
  await writeSlice("techs", sha, "techs", techs, compact);
  await writeSlice("civs", sha, "civs", sliceCivs({ civs }, en, tr), pretty);
  await writeSlice("unit-names", sha, "strings", sliceUnitNames(data.Unit, en), compact);
  await writeSlice("unit-names-tr", sha, "strings", sliceUnitNames(data.Unit, tr), pretty);
  await writeSlice("tree-nodes", sha, "observations", sliceTreeNodes(base), compact);
  await writeSlice("unit-tree", sha, "observations", sliceUnitTree(base), compact);
  await writeSlice("icon-items", sha, "items", sliceIconItems([...base, ...chronicles]), compact);
  await sliceArmorClasses(tree, sha);
  const source = { repo: REPO, file: "data/trees/*.json", sha, license: LICENSE };
  const civTree = { source, ...sliceCivTree(base, tr) };
  await writeFile("src/data/civ-tech-tree.json", `${JSON.stringify(civTree)}\n`);

  const combatUnits = sliceUnitCombat(base, data.Unit, tr);
  const combat = {
    source: { ...source, file: "data/data.json" },
    buildings: sliceBuildingNames(base, combatUnits, tr),
    units: combatUnits,
  };
  await writeFile("src/data/unit-combat.json", `${JSON.stringify(combat)}\n`);

  const techList = sliceTechs(base, data.Tech, en, tr);
  const techFile = {
    source: { ...source, file: "data/data.json" },
    buildings: sliceBuildingNames(base, techList, tr),
    techs: techList,
  };
  await writeFile("src/data/techs.json", `${JSON.stringify(techFile)}\n`);

  if (sha !== pinned) await movePin(pinned, sha);
  await rm(TMP, { recursive: true, force: true });
  process.stdout.write(`Sliced ${civCount} civs at ${sha}.\n`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
