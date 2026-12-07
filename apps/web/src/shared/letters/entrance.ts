import type { DropIn } from './word-moves';

// The words a page opens with drop onto their rules one after another.
export const dropInTurn = (position: number): DropIn => ({
  delay: 0.06 + position * 0.1,
  stagger: 0.016,
  height: 0.55,
  kick: 26,
});

// The words of a list that may be long. The last of those in the window
// starts to drop this many seconds after the first, however many they are.
const WINDOW_SECONDS = 0.4;

// How a word of such a list comes in, from where it is in a window of this
// height: the words in the window drop onto their lines from its top to its
// bottom, and one outside it stands at once. Dropping in turn by its place
// in the list, a word far down would still be arriving when it is scrolled
// to, beside words that stood from the start.
export const dropDownWindow = (
  { top, bottom }: { readonly top: number; readonly bottom: number },
  height: number,
): DropIn | undefined =>
  bottom <= 0 || top >= height
    ? undefined
    : {
        ...dropInTurn(0),
        delay: 0.06 + WINDOW_SECONDS * Math.max(0, top / height),
      };

// The title of a page is being read at once, so its letters land nearly
// together and stand still.
export const TITLE_DROP: DropIn = {
  delay: 0,
  stagger: 0.008,
  height: 0.6,
  kick: 0,
};

// The word a card asks for comes with every card of a round, and the eye
// waits for it. Its letters only settle onto the shelf: from under the line
// above the word, and within a tenth of a second.
export const PROMPT_DROP: DropIn = {
  delay: 0,
  stagger: 0.004,
  height: 0.16,
  kick: 0,
};

// The word to copy comes onto its line a moment after the word asked for.
export const TEMPLATE_DROP: DropIn = {
  delay: 0.1,
  stagger: 0.012,
  height: 0.5,
  kick: 0,
};

// A word that arrives on the shelf of practised words.
export const SHELF_DROP: DropIn = {
  delay: 0.12,
  stagger: 0.012,
  height: 1.1,
  kick: 20,
};

// The figures of a summary drop in one after another.
export const dropFigureInTurn = (position: number): DropIn => ({
  delay: 0.35 + position * 0.12,
  stagger: 0.03,
  height: 0.7,
  kick: 0,
});
