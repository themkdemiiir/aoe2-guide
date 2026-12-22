#!/usr/bin/env node
// Build-time Open Graph pictures: one card for each civ, build, unit and map guide, and a default.
// satori turns the markup into SVG and resvg turns that into PNG. Output: public/og/**, ignored by
// git and made again by each build. BaseLayout uses a card when its file exists, else the default.
// The cards are in English for both languages, because the names are.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import yaml from "js-yaml";
import satori from "satori";

const FONT = (p) => readFileSync(`node_modules/@fontsource/${p}`);
const FONTS = [
  {
    name: "Inter",
    weight: 400,
    style: "normal",
    data: FONT("inter/files/inter-latin-400-normal.woff"),
  },
  {
    name: "Inter",
    weight: 700,
    style: "normal",
    data: FONT("inter/files/inter-latin-700-normal.woff"),
  },
  {
    name: "Cinzel",
    weight: 600,
    style: "normal",
    data: FONT("cinzel/files/cinzel-latin-600-normal.woff"),
  },
];

const icons = JSON.parse(readFileSync("src/data/icon-map.json", "utf8"));
const cap = (text) => text[0].toUpperCase() + text.slice(1);

// `line` is the text under the name. `icon` is the picture beside it, drawn at a multiple of its size.
const TYPES = [
  {
    dir: "civilizations",
    seg: "civs",
    line: () => "Win rates, bonuses and matchups",
    icon: ({ slug }) => ({ file: icons.civs[slug], size: 208 }),
  },
  {
    dir: "build-orders",
    seg: "builds",
    line: ({ difficulty, durationMin }) =>
      `${cap(difficulty)} build order, about ${durationMin} minutes`,
    icon: ({ targetAge }) => ({
      file: `/images/aoe2/Ages/base_${targetAge}_age.png`,
      size: 192,
    }),
  },
  {
    dir: "units",
    seg: "units",
    line: ({ role }) => `${cap(role.en)}: stats, counters and hits to kill`,
    icon: ({ slug }) => ({ file: icons.units[slug], size: 144 }),
  },
  {
    dir: "maps",
    seg: "maps",
    line: ({ type }) => `${cap(type)} map: best civs and how to play it`,
  },
];

const OUT = "public/og";
// The dark band and the gold of the site (--color-keep, --color-gold, --color-on-side).
const KEEP = "#1d2638";
const GOLD = "#ddb049";
const WHITE = "#f9fafc";
const QUIET = "#cfd8e5";

const node = (style, children) => ({ type: "div", props: { style, children } });

const picture = ({ file, size }) => ({
  type: "img",
  props: {
    src: `data:image/png;base64,${readFileSync(`public${file}`, "base64")}`,
    width: size,
    height: size,
    style: { marginRight: 56 },
  },
});

const card = (title, line, icon) =>
  node(
    {
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      width: "100%",
      height: "100%",
      padding: "72px",
      backgroundColor: KEEP,
      borderBottom: `16px solid ${GOLD}`,
      fontFamily: "Inter",
      color: WHITE,
    },
    [
      node({ display: "flex", alignItems: "center", flexGrow: 1 }, [
        ...(icon ? [picture(icon)] : []),
        node({ display: "flex", flexDirection: "column", flex: 1 }, [
          node(
            {
              display: "flex",
              fontSize: title.length > 22 ? 68 : 92,
              fontFamily: "Cinzel",
              fontWeight: 600,
              lineHeight: 1.1,
            },
            title,
          ),
          node({ display: "flex", fontSize: 36, color: QUIET, marginTop: 24 }, line),
        ]),
      ]),
      node({ display: "flex", fontSize: 34, fontWeight: 700 }, "AOE2 Guide · aoe2guide.com"),
    ],
  );

async function render(...content) {
  const svg = await satori(card(...content), { width: 1200, height: 630, fonts: FONTS });
  return new Resvg(svg, { background: KEEP }).render().asPng();
}

mkdirSync(OUT, { recursive: true });
writeFileSync(
  join(OUT, "default.png"),
  await render("Age of Empires II Guide", "Win rates, build orders, unit counters and map guides", {
    file: icons.civs.britons,
    size: 208,
  }),
);
let count = 1;
for (const { dir, seg, line, icon } of TYPES) {
  mkdirSync(join(OUT, seg), { recursive: true });
  for (const file of readdirSync(`src/content/${dir}`).filter((f) => f.endsWith(".yaml"))) {
    const slug = file.replace(/\.yaml$/, "");
    const data = yaml.load(readFileSync(`src/content/${dir}/${file}`, "utf8"));
    writeFileSync(
      join(OUT, seg, `${slug}.png`),
      await render(data.name.en, line(data), icon?.({ ...data, slug })),
    );
    count++;
  }
}
console.log(`build:og: ${count} pictures`);
