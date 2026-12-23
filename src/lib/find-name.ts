// Finds a name from the letters that a visitor types.

/** Text without capital letters, accents and signs, so that "Şövalye" and "sovalye" are the same. */
const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\p{M}'’]/gu, "")
    .replaceAll("ı", "i")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Short names that players write. */
const SHORT: Record<string, string> = {
  xbow: "crossbow",
  xbows: "crossbow",
  maa: "man at arms",
  bbc: "bombard cannon",
};

/** "knights", "crossbowmen" and "xbow" as the name of one unit. */
const fullName = (asked: string) =>
  asked
    .replace(/\S+/g, (word) => SHORT[word] ?? word)
    .replace(/men\b/g, "man")
    .replace(/(\p{L}{3})s\b/gu, "$1");

function rank(name: string, asked: string): number | null {
  if (name.startsWith(asked)) return 0;
  const words = name.split(" ");
  const parts = asked.split(" ");
  if (parts.every((part) => words.some((word) => word.startsWith(part)))) return 1;
  return parts.every((part) => name.includes(part)) ? 2 : null;
}

/**
 * How well a text fits the typed letters: 0 when it starts with them, 1 when each typed word starts a
 * word of it, 2 when it holds each typed word, and `null` when it does not fit.
 */
export function matchRank(text: string, typed: string): number | null {
  const name = plain(text);
  const asked = plain(typed);
  return rank(name, asked) ?? rank(name, fullName(asked));
}
