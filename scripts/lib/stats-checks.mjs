// Checks on the head-to-head win rates that validate-stats.mjs runs.

// Each side is rounded to 2 decimals, so a pair can miss 100 by 0.01. The extra 1e-9 is float noise.
const MIRROR_TOLERANCE = 0.02 + 1e-9;

/** Issues of one table of `cells[a][b] = [winRate, games]`: b against a must mirror a against b. */
export function mirrorIssues(cells, label = "") {
  const issues = [];
  for (const [a, row] of Object.entries(cells)) {
    for (const [b, [rate, games]] of Object.entries(row)) {
      const pair = `${a} vs ${b}${label}`;
      const back = cells[b]?.[a];
      if (!back) issues.push(`${pair}: no mirror entry`);
      else if (Math.abs(rate + back[0] - 100) > MIRROR_TOLERANCE)
        issues.push(`${pair}: ${rate} + ${back[0]} is not 100`);
      else if (games !== back[1]) issues.push(`${pair}: games ${games} and ${back[1]} differ`);
    }
  }
  return issues;
}

/** civ-matchups-current.json: range, minimum games and mirror. */
export function currentMatchupIssues({ civs, minGames }) {
  const issues = [];
  for (const [a, row] of Object.entries(civs)) {
    for (const [b, [rate, games]] of Object.entries(row)) {
      if (!(rate >= 0 && rate <= 100)) issues.push(`${a} vs ${b}: winRate ${rate} out of [0,100]`);
      if (!(games >= minGames)) issues.push(`${a} vs ${b}: ${games} games, below ${minGames}`);
    }
  }
  return [...issues, ...mirrorIssues(civs)];
}

/** civ-game-length.json: `civs[civ][bracket] = [winRate, games]`, with known brackets and minimum games. */
export function gameLengthIssues({ civs, brackets, minGames }) {
  const issues = [];
  for (const [civ, row] of Object.entries(civs)) {
    for (const [bracket, [rate, games]] of Object.entries(row)) {
      const cell = `${civ} at ${bracket} minutes`;
      if (!brackets.includes(bracket)) issues.push(`${cell}: unknown bracket`);
      if (!(rate >= 0 && rate <= 100)) issues.push(`${cell}: winRate ${rate} out of [0,100]`);
      if (!(games >= minGames)) issues.push(`${cell}: ${games} games, below ${minGames}`);
    }
  }
  return issues;
}

/** civ-matchups-by-elo.json: `civs[a][b][elo] = [winRate, games]`. */
export function eloMatchupIssues({ civs, eloBuckets }) {
  return eloBuckets.flatMap((elo) => {
    const cells = Object.fromEntries(
      Object.entries(civs).map(([a, row]) => [
        a,
        Object.fromEntries(
          Object.entries(row)
            .filter(([, byElo]) => elo in byElo)
            .map(([b, byElo]) => [b, byElo[elo]]),
        ),
      ]),
    );
    return mirrorIssues(cells, ` (${elo})`);
  });
}

/**
 * Every civ slug that a stat file names: a `civs` object or list, and each `civ` or `opp` value.
 * With `pairKeys`, the opponents are object keys under each civ (`civs[a][b]`).
 */
export function civSlugsIn(doc, { pairKeys = false } = {}) {
  const slugs = new Set();
  const walk = (node, key) => {
    if (key === "civs") {
      for (const slug of Array.isArray(node) ? node : Object.keys(node)) slugs.add(slug);
    }
    if (node === null || typeof node !== "object") return;
    for (const [k, value] of Object.entries(node)) {
      if ((k === "civ" || k === "opp") && typeof value === "string") slugs.add(value);
      else walk(value, k);
    }
  };
  walk(doc, "");
  if (pairKeys) {
    for (const row of Object.values(doc.civs)) {
      for (const slug of Object.keys(row)) slugs.add(slug);
    }
  }
  return slugs;
}
