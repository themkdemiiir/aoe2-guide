// Cinzel draws small letters as small capitals, and in Turkish text its "i" becomes "İ". That is right
// for "Rehberi" and wrong for "Knight", so a Turkish title marks its English words.
const WORD = /([\s'()+,:–-]+)/;

/** The title in parts. `english` is true for the words that the English title has too. */
export function englishWords(title: string, titleEn: string) {
  const known = new Set(titleEn.toLowerCase().split(WORD));
  return title.split(WORD).map((text) => ({
    text,
    english: /[a-z]/i.test(text) && known.has(text.toLowerCase()),
  }));
}
