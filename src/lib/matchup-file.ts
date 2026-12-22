// The pair data of all civs, for pages at build time. The browser fetches the same file.
import { readFileSync } from "node:fs";
import type { MatchupData } from "./compare-view";

export const MATCHUPS: MatchupData = JSON.parse(readFileSync("public/matchup-data.json", "utf8"));
