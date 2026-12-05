import { seededRandom } from './random';

// Which letters of a word tip, and how far. A lean on every letter reads as
// a jittery typeface. So a shaky word stands straight and tightly set, and
// a few of its letters come loose and tip clearly, never two neighbors. The
// choice follows from the word, so it is the same on every render.

const TWO_FEET = 'mnhkHMNKARX';
const OPEN_TOP = 'uvwyUVWY';
const STEM = 'bdpqtfijBDEFPTJ';
// Set large, any letter with a foot shows its lean, so the choice is wider
// and words differ in which letters tip.
const ANY_FOOT = `${TWO_FEET}${STEM}rlELF`;

export type LeanStyle = {
  // A word that is shaky rather than settling: more letters tip, and further.
  readonly strong: boolean;
  // A word set small, where only a clear lean on a clear letter shows.
  readonly compact: boolean;
};

const shareOfLetters = ({ strong, compact }: LeanStyle): number => {
  if (compact) {
    return strong ? 0.3 : 0.13;
  }
  return strong ? 0.17 : 0.08;
};

const degrees = ({ strong, compact }: LeanStyle, draw: number): number => {
  if (compact) {
    return strong ? 13 + 6 * draw : 7 + 3 * draw;
  }
  return strong ? 9 + 4 * draw : 5 + 2 * draw;
};

const apart = (chosen: ReadonlyArray<number>, index: number): boolean =>
  chosen.every((other) => Math.abs(other - index) > 1);

// Taken first are letters on two feet, where a foot visibly leaves the rule,
// then letters open at the top, then letters with a stem, and any other
// only if the word has none of these. A leaning l or r is hard to read when
// small. The first letter stands if another can lean, so a word starts on a
// clean edge.
const chooseLetters = (
  characters: ReadonlyArray<string>,
  wanted: number,
  compact: boolean,
  random: () => number,
): Array<number> => {
  const kinds = compact
    ? [TWO_FEET, OPEN_TOP, STEM, undefined]
    : [ANY_FOOT, undefined];
  const chosen: Array<number> = [];
  for (const kind of kinds) {
    let free = characters
      .map((_character, index) => index)
      .filter((index) => {
        const eligible =
          kind === undefined
            ? chosen.length === 0
            : index > 0 && kind.includes(characters[index] ?? '');
        return eligible && apart(chosen, index);
      });
    while (chosen.length < wanted && free.length > 0) {
      const pick = free[Math.floor(random() * free.length)] ?? 0;
      chosen.push(pick);
      free = free.filter((index) => Math.abs(index - pick) > 1);
    }
  }
  return chosen.toSorted((first, second) => first - second);
};

// The lean in degrees of each letter that tips, by its place in the word.
export const chooseLeans = (
  characters: ReadonlyArray<string>,
  seed: number,
  style: LeanStyle,
): Map<number, number> => {
  const random = seededRandom(seed + 7);
  const wanted = Math.max(
    1,
    Math.round(characters.length * shareOfLetters(style)),
  );
  let direction = seed % 2 === 1 ? 1 : -1;
  const leans = new Map<number, number>();
  for (const index of chooseLetters(
    characters,
    wanted,
    style.compact,
    random,
  )) {
    const character = characters[index] ?? '';
    // Only a letter on two feet may tip to the right. Any other letter
    // leaning to the right reads as an italic, so it leans to the left, and
    // one that is open at the top leans further, or its lean would not show.
    const onTwoFeet = TWO_FEET.includes(character);
    const amount =
      degrees(style, random()) * (OPEN_TOP.includes(character) ? 1.3 : 1);
    leans.set(index, (onTwoFeet ? direction : -1) * amount);
    if (onTwoFeet) {
      direction = -direction;
    }
  }
  return leans;
};
