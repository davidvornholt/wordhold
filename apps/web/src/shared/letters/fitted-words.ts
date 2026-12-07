import type { Hold } from './hold';

export type FittedWord = {
  readonly text: string;
  readonly hold: Hold;
};

// The words to fit as one string, which changes only when a word, its hold
// or the width of the letters changes. A word may hold any character, a
// line break too, so the string is JSON and not joined by a separator.
export const fittedKey = (
  narrow: boolean,
  words: ReadonlyArray<FittedWord>,
): string =>
  JSON.stringify([narrow, ...words.map((word) => [word.hold, word.text])]);

// The words such a string was made of.
export const fittedWords = (key: string): ReadonlyArray<FittedWord> => {
  const [, ...pairs] = JSON.parse(key) as [boolean, ...Array<[Hold, string]>];
  return pairs.map(([hold, text]) => ({ hold, text }));
};
