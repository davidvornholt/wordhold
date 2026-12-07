import type { DropIn } from './word-moves';

// The words a page opens with drop onto their rules one after another.
export const dropInTurn = (position: number): DropIn => ({
  delay: 0.06 + position * 0.1,
  stagger: 0.016,
  height: 0.55,
  kick: 26,
});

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
