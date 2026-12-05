import { seededRandom } from './random';

// The letters a language is mostly written with, the most frequent first.
const ALPHABETS: Readonly<Record<string, string>> = {
  de: 'enisratdhulcgmobwfkzvpüäöß',
  en: 'etaoinshrdlucmwfgypbvk',
  es: 'eaosrnidlctumpbgvyqhfzjñ',
  fr: 'esaitnrulodcpmévqfbghjàè',
};
const ANY_ALPHABET = 'etaoinsrhldcumfpgwybvk';

// Loose letters of a language, for a heap: mixed, so no word can be read
// from them, and the same letters every time for the same seed.
export const looseLetters = (
  language: string,
  count: number,
  seed: number,
): ReadonlyArray<string> => {
  const alphabet = [...(ALPHABETS[language] ?? ANY_ALPHABET)];
  const random = seededRandom(seed);
  const letters: Array<string> = [];
  let remaining: Array<string> = [];
  while (letters.length < count) {
    if (remaining.length === 0) {
      remaining = [...alphabet];
    }
    const [letter] = remaining.splice(
      Math.floor(random() * remaining.length),
      1,
    );
    if (letter !== undefined) {
      letters.push(letter);
    }
  }
  return letters;
};
