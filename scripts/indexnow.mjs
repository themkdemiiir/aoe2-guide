#!/usr/bin/env node
// Tells IndexNow search engines which pages changed. It prints the request and sends nothing
// unless `--send` is given.
//
// Usage: node scripts/indexnow.mjs --since <YYYY-MM-DD> [--send]
//
// Send only after the deploy, because the engines fetch the key file and the pages at once.
// Protocol: https://www.indexnow.org/documentation

import { readdirSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";

const HOST = "aoe2guide.com";
const ENDPOINT = "https://api.indexnow.org/indexnow";
// The protocol limit of one request.
const MAX_URLS = 10_000;

const { values } = parseArgs({
  options: { since: { type: "string" }, send: { type: "boolean", default: false } },
});
if (!/^\d{4}-\d{2}-\d{2}$/.test(values.since)) throw new Error("--since <YYYY-MM-DD> is required");

const keys = readdirSync("public").filter((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (keys.length !== 1)
  throw new Error(`public/ must hold one IndexNow key file, not ${keys.length}`);
const key = readFileSync(`public/${keys[0]}`, "utf8").trim();
if (`${key}.txt` !== keys[0]) throw new Error(`public/${keys[0]} does not hold its own name`);

const dates = JSON.parse(readFileSync("src/data/content-dates.json", "utf8"));
const urlList = Object.entries(dates)
  .filter(([, entry]) => entry.date >= values.since)
  // A key without a locale stands for both languages.
  .flatMap(([url]) => (/^\/(en|tr)\//.test(url) ? [url] : [`/en${url}`, `/tr${url}`]))
  .map((url) => `https://${HOST}${url}`)
  .sort();
if (urlList.length > MAX_URLS) throw new Error(`${urlList.length} URLs, above ${MAX_URLS}`);

const body = { host: HOST, key, urlList };
process.stdout.write(`${JSON.stringify(body, null, 2)}\n${urlList.length} URLs\n`);

if (!values.send) {
  process.stdout.write(`Not sent. Add --send to POST to ${ENDPOINT}.\n`);
} else if (urlList.length) {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  });
  // 200 is accepted, 202 is accepted with the key check still to come.
  if (res.status !== 200 && res.status !== 202) {
    throw new Error(`IndexNow answered ${res.status}: ${await res.text()}`);
  }
  process.stdout.write(`IndexNow answered ${res.status}.\n`);
}
