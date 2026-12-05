import type { Fall } from './fall';
import { throwLetter } from './fall';
import { createWord, removeWord, wordFontSize } from './word';

// A word that does not hold: it stands on its shelf for a moment, then its
// letters tip over one after another and fall to the floor below, where
// they stay lying. Under reduced motion they lie there at once.

export type Shed = {
  // The element the word stands in before it falls. It is left empty.
  readonly element: HTMLElement;
  readonly text: string;
  // Where the letters fall to.
  readonly fall: Fall;
  // Seconds the word stands before its first letter tips over, and between
  // two letters.
  readonly delay: number;
  readonly stagger: number;
};

// A word that falls from the shelf of a page that could not be shown.
export const SHELF_FALL = { delay: 0.55, stagger: 0.085 } as const;

export const shedWord = ({
  element,
  text,
  fall,
  delay,
  stagger,
}: Shed): void => {
  // The word is set once to learn where each letter stands, then every
  // letter is handed to the fall at that very place.
  const word = createWord(element, text, 'held');
  const size = wordFontSize(word);
  const layer = fall.layer.getBoundingClientRect();
  const baseline = element.getBoundingClientRect().bottom - layer.top;
  const stood = word.letters.map((letter) => ({
    character: letter.character,
    glyph: letter.glyph,
    left: letter.element.getBoundingClientRect().left - layer.left,
  }));
  removeWord(word);
  for (const [position, letter] of stood.entries()) {
    throwLetter(fall, {
      ...letter,
      angle: 0,
      size,
      baseline,
      delay: delay + position * stagger,
    });
  }
};
