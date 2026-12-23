// The tools that this site offers to an AI agent in the browser (WebMCP). Each tool only reads, and
// answers with numbers, their sample and the address of the page that shows them.
// https://developer.chrome.com/docs/ai/webmcp/imperative-api
import { duel } from "./combat";
import { type MatchupData, pairOf } from "./compare-view";
import { type Cube, sliceWinRate } from "./cube-query";
import { canon, mapName } from "./map-names";
import { margin, type Rate, verdict } from "./rates";
import { COMBAT, canDuel, totalCost } from "./unit-data";
import { duelCaveat } from "./unit-versus";

const SITE = "https://aoe2guide.com";
const FILES = { civ: "civs", unit: "units", map: "maps", build_order: "build-orders" } as const;
type Kind = keyof typeof FILES;
type Entry = { slug: string; name: string | { en: string; tr: string } };

export interface AgentTool {
  name: string;
  description: string;
  inputSchema: object;
  annotations: { readOnlyHint: true };
  execute: (input: Record<string, string>) => Promise<object>;
}

interface Sources {
  /** Reads a data file of this site. */
  load: <T>(path: string) => Promise<T>;
  /** The full-text search of the site. */
  search: (query: string) => Promise<{ title: string; url: string; excerpt: string }[]>;
}

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** The slug for a name or a slug, in any case. The error lists what exists, so an agent can try again. */
function find(what: string, wanted: string, slugs: string[]): string {
  const slug = slugs.find((s) => plain(s) === plain(wanted));
  if (!slug) throw new Error(`No ${what} "${wanted}". Use one of: ${slugs.join(", ")}.`);
  return slug;
}

const shown = (rate: Rate | null) =>
  rate && {
    winRate: rate[0],
    games: rate[1],
    margin95: Number(margin(rate).toFixed(1)),
    result: { ahead: "wins more", behind: "loses more", even: "too close to call" }[verdict(rate)],
  };

const text = (description: string) => ({ type: "string", description });
const schema = (properties: Record<string, object>, required = Object.keys(properties)) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
const CIV = "Name of a civilization, such as Franks";

export function agentTools({ load, search }: Sources): AgentTool[] {
  const readOnly = { readOnlyHint: true } as const;
  return [
    {
      name: "search_guide",
      description:
        "Search all pages of this Age of Empires II guide. Use it for questions about strategy, terms and mechanics.",
      inputSchema: schema({ query: text("Words to look for") }),
      annotations: readOnly,
      execute: async ({ query }) => ({ results: await search(query) }),
    },
    {
      name: "get_entry",
      description:
        "Get everything that this guide knows about one civ, unit, map or build order: bonuses, stats, counters, win rates or steps.",
      inputSchema: schema({
        kind: { type: "string", enum: Object.keys(FILES), description: "What to look up" },
        name: text("Its English name, such as Franks, Knight, Arabia or 1-Stable Scouts"),
      }),
      annotations: readOnly,
      execute: async ({ kind, name }) => {
        const file = FILES[kind as Kind];
        if (!file)
          throw new Error(`No kind "${kind}". Use one of: ${Object.keys(FILES).join(", ")}.`);
        const { items } = await load<{ items: Entry[] }>(`/data/${file}.json`);
        const namesOf = ({ slug, name: names }: Entry) =>
          [slug, ...(typeof names === "string" ? [names] : Object.values(names))].map(plain);
        const entry = items.find((item) => namesOf(item).includes(plain(name)));
        if (!entry) {
          throw new Error(
            `No ${kind} "${name}". Use one of: ${items.map(({ slug }) => slug).join(", ")}.`,
          );
        }
        return entry;
      },
    },
    {
      name: "compare_civs",
      description:
        "Win rate of one civ against another civ in ranked 1v1 games, in total, by rating and by map. All rates are those of civ_a.",
      inputSchema: schema({ civ_a: text(CIV), civ_b: text(CIV) }),
      annotations: readOnly,
      execute: async ({ civ_a, civ_b }) => {
        const data = await load<MatchupData>("/matchup-data.json");
        const slugs = [...new Set(Object.keys(data.pairs).flatMap((pair) => pair.split("|")))];
        const [a, b] = [find("civ", civ_a, slugs), find("civ", civ_b, slugs)];
        if (a === b) throw new Error("Choose two different civs.");
        const page = `${SITE}/en/matchups/?a=${a}&b=${b}`;
        const pair = pairOf(data, a, b);
        if (!pair)
          return { civ_a: a, civ_b: b, note: "Fewer than 50 games between these civs.", page };
        return {
          civ_a: a,
          civ_b: b,
          archive: pair.all && { ...data.archive, ...shown(pair.all) },
          currentUpdate: pair.now && { ...data.period, ...shown(pair.now) },
          archiveByRating: pair.elo.map(({ label, rate }) => ({ rating: label, ...shown(rate) })),
          archiveByMap: pair.map.map(({ key, rate }) => ({ map: mapName(key), ...shown(rate) })),
          page,
        };
      },
    },
    {
      name: "compare_units",
      description:
        "Let two units fight one on one with base values, without upgrades or civ bonuses. Gives damage, hits to kill, the winner and what the numbers leave out.",
      inputSchema: schema({
        unit_a: text("Name of a unit, such as Knight"),
        unit_b: text("Name of a unit, such as Pikeman"),
      }),
      annotations: readOnly,
      execute: async ({ unit_a, unit_b }) => {
        const slugs = Object.keys(COMBAT).filter(canDuel);
        const [a, b] = [find("unit", unit_a, slugs), find("unit", unit_b, slugs)];
        const { onA, onB, winner, hpLeft } = duel(COMBAT[a], COMBAT[b]);
        const caveats = {
          close: "The ranged unit cannot hit a target this close.",
          range: "The loser has range and can shoot before the winner arrives.",
          cost: "The winner costs more than it kills, so the loser wins the trade in resources.",
        };
        const caveat = duelCaveat(a, b);
        const side = (slug: string, attack: typeof onA) => ({
          unit: slug,
          hp: COMBAT[slug].hp,
          totalCost: totalCost(COMBAT[slug]),
          damagePerHit: attack?.damage ?? null,
          hitsToKill: attack?.hits ?? null,
        });
        return {
          unit_a: side(a, onB),
          unit_b: side(b, onA),
          winner: winner && { a, b }[winner],
          winnerHpLeft: hpLeft,
          caveat: caveat && caveats[caveat],
          page: `${SITE}/en/units/compare/#${a}-vs-${b}`,
        };
      },
    },
    {
      name: "civ_win_rate",
      description:
        "Win rate of a civ in ranked 1v1 games for any mix of map, rating and game update. Leave a filter out to count all games since October 2023.",
      inputSchema: schema(
        {
          civ: text(CIV),
          map: text("Name of a map, such as Arabia"),
          rating: text('A bracket such as "1000-1199", or "1650+", "1800+" or "2000+"'),
          update: text("Number of a game update, such as 188329"),
        },
        ["civ"],
      ),
      annotations: readOnly,
      execute: async ({ civ, map, rating, update }) => {
        const cube = await load<Cube>("/civ-cube.json");
        const slug = find("civ", civ, cube.civs);
        const key = map ? cube.maps.find((m) => canon(m) === canon(map)) : "";
        if (key === undefined)
          throw new Error(`No map "${map}". Use one of: ${cube.maps.map(mapName).join(", ")}.`);
        const above = rating?.match(/^(1650|1800|2000)\+$/)?.[1];
        const elo = above ? `cum:${above}` : (rating ?? "");
        if (elo && !above && !cube.elos.includes(elo)) {
          throw new Error(
            `No rating "${rating}". Use one of: ${cube.elos.join(", ")}, 1650+, 1800+, 2000+.`,
          );
        }
        const patches = cube.months.map(({ patch }) => patch);
        if (update && !patches.includes(update))
          throw new Error(`No update "${update}". Use one of: ${patches.join(", ")}.`);
        const { wr, games } = sliceWinRate(cube, { civ: slug, map: key, elo, patch: update });
        const query = new URLSearchParams({ civ: slug, map: key, elo, patch: update ?? "" });
        for (const [name, value] of [...query]) if (!value) query.delete(name);
        return {
          civ: slug,
          map: key && mapName(key),
          rating: rating ?? "",
          update: update ?? "",
          ...(wr === null ? { games: 0 } : shown([wr, games])),
          page: `${SITE}/en/explorer/?${query}`,
        };
      },
    },
  ];
}
