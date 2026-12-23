// The data files under /data/, for AI tools and other programs. They hold what the pages show, from
// the same sources, with the period and the sample of every rate.
import { getCollection } from "astro:content";
import gameLength from "@data/civ-game-length.json";
import civMeta from "@data/civ-meta.json";
import { type Locale, locales } from "@/i18n/locales";
import { localizedPath } from "@/i18n/utils";
import { bonusDamage } from "./armor-classes";
import { canAttack } from "./combat";
import { dedupedMetaMaps, type MapCiv, mapData } from "./data-maps";
import { canon, mapName } from "./map-names";
import type { Rate } from "./rates";
import { PERIOD } from "./site-stats";
import { TECH_BUILDINGS, TECHS } from "./tech-data";
import { unitCounters } from "./unit-counters";
import { AGE_KEYS, BUILDINGS, COMBAT } from "./unit-data";

const SITE = "https://aoe2guide.com";
const RATE_SOURCE =
  "Win rates: aoestats.io, ranked random map games. winRate is in percent, games is the sample.";
const GAME_SOURCE =
  "Unit, technology and civilization facts: SiegeEngineers/aoe2techtree. Age of Empires II is a trademark of Microsoft. The Game Content Usage Rules of Microsoft apply.";

const pagesOf = (path: string) =>
  Object.fromEntries(locales.map((lang: Locale) => [lang, `${SITE}${localizedPath(path, lang)}`]));

type Cell = { games: number; winRate: number };
type Ladder = Cell & {
  ci95: [number, number];
  tier: string | null;
  playRate: number;
} & Record<"byElo" | "byMap" | "byPatch", Record<string, Cell>>;

const listed = (rates: Record<string, Rate>) =>
  Object.fromEntries(
    Object.entries(rates).map(([key, [winRate, games]]) => [key, { winRate, games }]),
  );

async function civs() {
  const ladders = civMeta.civs as unknown as Record<
    string,
    { "1v1": Ladder | null; team: Ladder | null }
  >;
  const lengths = gameLength.civs as unknown as Record<string, Record<string, Rate>>;
  const headline = (ladder: Ladder | null) =>
    ladder && {
      winRate: ladder.winRate,
      games: ladder.games,
      range95: ladder.ci95,
      pickRate: ladder.playRate,
      tier: ladder.tier,
    };
  return (await getCollection("civilizations")).map(({ id, data }) => {
    const { "1v1": solo, team } = ladders[id];
    return {
      slug: id,
      name: data.name,
      pages: pagesOf(`/civs/${id}`),
      tagline: data.tagline,
      bonuses: data.bonuses,
      teamBonus: data.teamBonus,
      uniqueTechs: data.uniqueTechs,
      uniqueUnits: Object.entries(COMBAT)
        .filter(([, unit]) => unit.civs.length === 1 && unit.civs[0] === id)
        .map(([slug]) => slug),
      ranked1v1: solo && {
        ...headline(solo),
        byRating: solo.byElo,
        byGameLengthMinutes: listed(lengths[id] ?? {}),
        byMap: Object.fromEntries(
          Object.entries(solo.byMap).map(([key, cell]) => [mapName(key), cell]),
        ),
        byUpdate: solo.byPatch,
      },
      rankedTeam: headline(team),
    };
  });
}

async function units() {
  const pages = new Map((await getCollection("units")).map((u) => [u.id, u.data]));
  return Object.entries(COMBAT).map(([slug, unit]) => {
    const counters = unitCounters(slug, pages.get(slug)?.description?.en);
    return {
      slug,
      name: unit.name,
      pages: pages.has(slug) ? pagesOf(`/units/${slug}`) : null,
      age: AGE_KEYS[unit.age - 1],
      building: BUILDINGS[unit.building],
      civs: unit.civs,
      cost: unit.cost,
      hp: unit.hp,
      attack: canAttack(unit) ? { melee: unit.attack[4] ?? 0, pierce: unit.attack[3] ?? 0 } : null,
      bonusDamage: bonusDamage(unit.attack, "en"),
      armor: { melee: unit.armor[4] ?? 0, pierce: unit.armor[3] ?? 0 },
      range: unit.range,
      speed: unit.speed,
      reloadSeconds: unit.reload,
      strongAgainst: counters?.strongVs ?? null,
      weakAgainst: counters?.weakVs ?? null,
    };
  });
}

const techs = async () =>
  Object.entries(TECHS).map(([slug, { age, building, seconds, civs, ...tech }]) => ({
    slug,
    name: tech.name,
    pages: { en: `${pagesOf("/techs").en}#${slug}`, tr: `${pagesOf("/techs").tr}#${slug}` },
    age: AGE_KEYS[age - 1],
    building: TECH_BUILDINGS[building],
    effect: tech.effect,
    cost: tech.cost,
    researchSeconds: seconds,
    civs,
  }));

async function maps() {
  const written = new Map((await getCollection("maps")).map((m) => [canon(m.id), m]));
  const ranking = (rows: MapCiv[] | undefined) =>
    rows?.map(({ civ, winRate, games }) => ({ civ, winRate, games })) ?? null;
  return dedupedMetaMaps().map(({ key, slug, period }) => {
    const entry = written.get(canon(slug));
    const { "1v1": solo, team } = mapData(key);
    return {
      slug: entry?.id ?? slug,
      name: mapName(key),
      pages: pagesOf(`/maps/${entry?.id ?? slug}`),
      type: entry?.data.type ?? null,
      period,
      civs1v1: ranking(solo?.all),
      civsTeam: ranking(team?.all),
    };
  });
}

const buildOrders = async () =>
  (await getCollection("build-orders")).map(({ id, data }) => ({
    slug: id,
    name: data.name,
    pages: pagesOf(`/builds/${id}`),
    difficulty: data.difficulty,
    targetAge: data.targetAge,
    durationMinutes: data.durationMin,
    checkedWithUpdate: data.checkedPatch,
    recommendedCivs: data.civsRecommended,
    intro: data.intro ?? null,
    steps: data.steps.map(({ villagers, phase, time, assign, note, resources }) => ({
      villagers,
      ageReached: phase,
      time,
      do: assign,
      note,
      villagersOn: resources,
    })),
  }));

interface DataFile {
  description: string;
  source: string;
  period?: typeof PERIOD;
  load: () => Promise<object[]>;
}

export const DATA_FILES: Record<string, DataFile> = {
  civs: {
    description:
      "Every civilization: bonuses, unique technologies and units, and win rates in ranked 1v1 and team games by rating, game length, map and game update.",
    source: `${RATE_SOURCE} ${GAME_SOURCE}`,
    period: PERIOD,
    load: civs,
  },
  units: {
    description:
      "Every unit: cost, hit points, attack, bonus damage, armor, range, speed, the civs that have it, and what it beats and loses to.",
    source: GAME_SOURCE,
    load: units,
  },
  techs: {
    description:
      "Every technology: its effect, cost, research time, age and building, and the civs that can research it.",
    source: GAME_SOURCE,
    load: techs,
  },
  maps: {
    description:
      "Every ranked map: its type and the win rate of each civ on it. period is null for a map outside the current week, and its numbers then come from the archive.",
    source: RATE_SOURCE,
    load: maps,
  },
  "build-orders": {
    description:
      "Every build order as steps with villager counts, times and the villagers on each resource.",
    source: "Written for this site and checked against pro play.",
    load: buildOrders,
  },
};

/** The table of contents at /data/index.json. */
export const dataIndex = () => ({
  about:
    "AOE2 Guide in machine-readable form. All files are static JSON, free to read without a key.",
  guide: `${SITE}/llms.txt`,
  currentUpdate: PERIOD.patch,
  period: PERIOD,
  files: [
    ...Object.entries(DATA_FILES).map(([name, { description }]) => ({
      url: `${SITE}/data/${name}.json`,
      description,
    })),
    {
      url: `${SITE}/matchup-data.json`,
      description:
        "Win rate of every civ against every other civ, by rating and map. The note field explains the short form.",
    },
    {
      url: `${SITE}/civ-cube.json`,
      description:
        "Games and wins of every civ by rating, map and game update. Each row is [civ, rating, map, update, games, wins], and the first four are positions in the lists civs, elos, maps and months.",
    },
  ],
  pages: {
    markdown:
      "Every page has a Markdown copy: replace the last slash of its address with .md, as in /en/civs/franks.md.",
    compareCivs: `${SITE}/en/matchups/?a={civ}&b={civ}`,
    compareUnits: `${SITE}/en/units/compare/#{unit}-vs-{unit}`,
    search: `${SITE}/en/search/?q={words}`,
    winRate: `${SITE}/en/explorer/?civ={civ}&map={map}&elo={rating}&patch={update}`,
  },
});
