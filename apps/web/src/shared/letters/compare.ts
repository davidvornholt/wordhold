// Which typed letters were right and stay, which were wrong and fall, and
// which letters of the right word were missing. Positions count characters
// of the two texts as they were given. A capital letter is not its small
// one: grading keeps case, so a small h where the book has a capital falls.

export type Comparison = {
  // Pairs of a typed position and the position it holds in the right word.
  readonly kept: ReadonlyArray<readonly [number, number]>;
  // Typed positions that have no place in the right word.
  readonly dropped: ReadonlyArray<number>;
};

const allDropped = (length: number): Comparison => ({
  kept: [],
  dropped: Array.from({ length }, (_unused, index) => index),
});

// How many letters of an equally long answer may be wrong for it to be
// compared letter for letter: two, or a third of a longer answer.
const FEW_WRONG = 2;
const WRONG_SHARE = 3;

// Equally long and wrong in only a few places: letter for letter, so a
// swapped pair falls as two letters instead of shifting half the word.
const samePlaces = (
  typed: ReadonlyArray<string>,
  right: ReadonlyArray<string>,
): Comparison | undefined => {
  if (typed.length !== right.length) {
    return;
  }
  const kept: Array<readonly [number, number]> = [];
  const dropped: Array<number> = [];
  for (const [index, character] of typed.entries()) {
    if (character === right[index]) {
      kept.push([index, index]);
    } else {
      dropped.push(index);
    }
  }
  return dropped.length <=
    Math.max(FEW_WRONG, Math.floor(typed.length / WRONG_SHARE))
    ? { kept, dropped }
    : undefined;
};

// The lengths of the longest common subsequences of every pair of endings.
const commonLengths = (
  typed: ReadonlyArray<string>,
  right: ReadonlyArray<string>,
): Array<Array<number>> => {
  const lengths = Array.from({ length: typed.length + 1 }, () =>
    new Array<number>(right.length + 1).fill(0),
  );
  for (let row = typed.length - 1; row >= 0; row -= 1) {
    for (let column = right.length - 1; column >= 0; column -= 1) {
      const below = lengths[row + 1]?.[column] ?? 0;
      const beside = lengths[row]?.[column + 1] ?? 0;
      const across = lengths[row + 1]?.[column + 1] ?? 0;
      const cells = lengths[row];
      if (cells) {
        cells[column] =
          typed[row] === right[column] ? across + 1 : Math.max(below, beside);
      }
    }
  }
  return lengths;
};

export const compareAnswer = (
  typedText: string,
  rightText: string,
): Comparison => {
  const typed = [...typedText];
  const right = [...rightText];
  const letterForLetter = samePlaces(typed, right);
  if (letterForLetter) {
    return letterForLetter;
  }
  const lengths = commonLengths(typed, right);
  // Less than half of the word is there: nothing of the answer stays.
  if ((lengths[0]?.[0] ?? 0) * 2 < right.length) {
    return allDropped(typed.length);
  }
  const kept: Array<readonly [number, number]> = [];
  const dropped: Array<number> = [];
  let row = 0;
  let column = 0;
  while (row < typed.length && column < right.length) {
    if (typed[row] === right[column]) {
      kept.push([row, column]);
      row += 1;
      column += 1;
    } else if (
      (lengths[row + 1]?.[column] ?? 0) >= (lengths[row]?.[column + 1] ?? 0)
    ) {
      dropped.push(row);
      row += 1;
    } else {
      column += 1;
    }
  }
  for (; row < typed.length; row += 1) {
    dropped.push(row);
  }
  return { kept, dropped };
};
