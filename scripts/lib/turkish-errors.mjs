// Repairs errors in the Turkish strings of the game. The English string is the proof for each one.

/**
 * Replaces each wrong text in `data`. Stops when the game has corrected a string, so that the list
 * does not outlive its errors.
 */
export function repairStrings(data, errors) {
  let text = JSON.stringify(data);
  for (const [wrong, right] of errors) {
    if (!text.includes(wrong)) throw new Error(`Turkish strings no longer hold "${wrong}"`);
    text = text.replaceAll(wrong, right);
  }
  return JSON.parse(text);
}
