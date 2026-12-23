#!/usr/bin/env node
// Copies the pictures that the site shows from an installed copy of the game, as WebP files.
// Usage: node scripts/import-game-art.mjs <path of AoE2DE>. It needs ImageMagick, because the
// portraits are DDS files. Run it again when a map, a civ or a unit is new.
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const OUT = "public/images/game";
/** The blue of player one. The portraits are transparent where the game puts the player colour. */
const PLAYER_BLUE = "#1f4fae";

const game = process.argv[2];
if (!game) throw new Error("usage: node scripts/import-game-art.mjs <path of AoE2DE>");
const art = path.join(game, "resources/_common/wpfg/resources");
const portraits = path.join(game, "widgetui/textures/ingame/units");
const canon = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
const json = (file) => JSON.parse(readFileSync(file, "utf8"));

// Names that the picture files spell in another way than the statistics or the site.
const MAP_FILES = {
  amazontunnel: "amazontunnels",
  passage: "thepassage",
  scandanavia: "scandinavia",
};
const CIV_FILES = { hindustanis: "indians" };

async function save(picture, name, options) {
  const to = path.join(OUT, `${name}.webp`);
  mkdirSync(path.dirname(to), { recursive: true });
  writeFileSync(to, await picture.webp({ effort: 5, ...options }).toBuffer());
}

const maps = new Set(
  [
    ...Object.keys(json("src/data/map-meta.json").maps),
    ...readdirSync("src/content/maps").map((file) => path.parse(file).name),
  ].map(canon),
);
// The scenes have dithered colours, and a light blur halves their size.
for (const [folder, dir, prepare, options] of [
  ["maps", "mappoolicon", (picture) => picture.blur(0.6), { quality: 70 }],
  ["minimaps", "mapicons", (picture) => picture, { quality: 78, alphaQuality: 80 }],
]) {
  const files = new Map(
    readdirSync(path.join(art, dir))
      .filter((file) => /^(rm|sm)_/.test(file))
      .map((file) => [canon(path.parse(file).name.slice(3)), file]),
  );
  for (const map of maps) {
    const file = files.get(MAP_FILES[map] ?? map);
    if (!file) throw new Error(`${dir} has no picture for "${map}"`);
    await save(prepare(sharp(path.join(art, dir, file))), `${folder}/${map}`, options);
  }
}

// Ink drawings: black lines, and the transparency holds the shades.
for (const file of readdirSync("src/content/civilizations")) {
  const civ = path.parse(file).name;
  const drawing = path.join(art, "history", `history_${CIV_FILES[civ] ?? civ}.png`);
  await save(sharp(drawing).resize(900), `civs/${civ}`, { quality: 40, alphaQuality: 45 });
}

// The extension of the portraits is .DDS for some and .dds for others.
const portraitFiles = new Map(readdirSync(portraits).map((file) => [file.toLowerCase(), file]));
const icons = new Set(Object.values(json("src/data/icon-map.json").units));
for (const icon of icons) {
  const id = path.parse(icon).name;
  const file = portraitFiles.get(`${id.padStart(3, "0")}_50730.dds`);
  if (!file) throw new Error(`the game has no portrait for ${icon}`);
  const png = execFileSync("magick", [path.join(portraits, file), "png:-"], {
    maxBuffer: 2 ** 24,
  });
  const picture = sharp(png).flatten({ background: PLAYER_BLUE });
  await save(picture.clone(), `units/${id}`, { quality: 78 });
  await save(picture.clone().resize(96), `units/${id}-96`, { quality: 82 });
}
// One seamless grey tile of the game's parchment. CSS tints it with the colour of the page.
const sheet = path.join(game, "widgetui/textures/backgrounds/popup_menu_bg.png");
const grain = sharp(
  await sharp(sheet)
    .extract({ left: 380, top: 330, width: 600, height: 520 })
    .resize(300)
    .removeAlpha()
    .greyscale()
    .blur(0.8)
    .toBuffer(),
);
/** Standard deviation of the grain in grey levels: enough to feel like paper, too little to disturb a text. */
const GRAIN = 3;
const { mean, stdev } = (await grain.stats()).channels[0];
const corner = await grain.linear(GRAIN / stdev, 128 - (mean * GRAIN) / stdev).toBuffer();
const mirrored = [
  { input: corner, left: 0, top: 0 },
  { input: await sharp(corner).flop().toBuffer(), left: 300, top: 0 },
  { input: await sharp(corner).flip().toBuffer(), left: 0, top: 260 },
  { input: await sharp(corner).flip().flop().toBuffer(), left: 300, top: 260 },
];
const tile = { create: { width: 600, height: 520, channels: 3, background: "#808080" } };
await save(sharp(tile).composite(mirrored), "parchment", { quality: 60 });
console.log(`${maps.size} maps, ${icons.size} unit portraits and all civ drawings → ${OUT}`);
