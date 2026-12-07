import type { Hold } from './hold';
import { wordWidth } from './metrics';

// The room a shelf takes beside its word, and a little air.
const SHELF_EXTRA = 0.15;

// How much room a word needs on a line that fits its words, in em.
export const fitWidth = (text: string, hold: Hold): number =>
  wordWidth(text, hold) + SHELF_EXTRA;

// The limits of a line that fits its words (WordFit), in pixels: the
// largest and smallest size of its letters, and its width. They are custom
// properties, which only an element inside the line can resolve.
const lineLimits = (line: HTMLElement) => {
  const probe = document.createElement('span');
  probe.style.cssText =
    'position:absolute;visibility:hidden;font-size:var(--word-max,6rem);width:100cqi;height:var(--word-min,0px)';
  line.append(probe);
  const style = getComputedStyle(probe);
  const limits = {
    largest: Number.parseFloat(style.fontSize),
    room: Number.parseFloat(style.width),
    smallest: Number.parseFloat(style.height) || 0,
  };
  probe.remove();
  return limits;
};

// The size in pixels a text would stand at on a line that fits its words,
// whatever stands on that line now.
export const fittedSize = (
  line: HTMLElement,
  text: string,
  hold: Hold,
): number => {
  const { largest, room, smallest } = lineLimits(line);
  return Math.max(smallest, Math.min(largest, room / fitWidth(text, hold)));
};

// Whether a text fits a line that fits its words, at the line's smallest
// size if need be. One that does not runs past the end of the line.
export const fitsLine = (
  line: HTMLElement,
  text: string,
  hold: Hold,
): boolean => {
  const { room, smallest } = lineLimits(line);
  return fitWidth(text, hold) * smallest <= room;
};

// A line holds about this many letters at the smallest size standing
// letters are set in, on a phone and on a wider screen.
const MOST_LETTERS_NARROW = 21;
const MOST_LETTERS_WIDE = 46;

// Whether a text is short enough to stand on one line. A longer one is
// set as text, which wraps.
export const standsOnOneLine = (text: string, narrow: boolean): boolean =>
  [...text].length <= (narrow ? MOST_LETTERS_NARROW : MOST_LETTERS_WIDE);
