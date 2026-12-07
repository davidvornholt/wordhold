import type { Tail } from './ink';

// The gap a rule leaves for the tail of a letter that stands on it: a piece
// of the page over the rule (tail-gap in letters.css). It is an element of
// its own, which follows its letter and takes no room. So it lies under
// every letter of the word and covers nothing but the rule, and it stays
// level and on whole pixels when its letter leans.

const RADIANS = Math.PI / 180;

// Where in its word a letter with a tail stands.
export type TailPlace = {
  // It is the first or the last letter of the word, where a shelf ends.
  readonly first: boolean;
  readonly last: boolean;
  // Nothing of a letter stands between its tail and the tail of the letter
  // before, so the two gaps become one.
  readonly joins: boolean;
};

// Make the gap for the tail of a letter that is `width` em wide.
export const createGap = (
  tail: Tail,
  width: number,
  at: TailPlace,
): HTMLElement => {
  const gap = document.createElement('span');
  gap.className = 'tail-gap';
  const { style } = gap;
  style.setProperty('--tail-width', `${width.toFixed(3)}em`);
  style.setProperty('--tail-left', `${tail.left.toFixed(3)}em`);
  style.setProperty('--tail-right', `${tail.right.toFixed(3)}em`);
  style.setProperty('--tail-depth', `${tail.depth.toFixed(3)}em`);
  if (at.first && tail.opens) {
    style.setProperty('--tail-opens', '1');
  }
  if (at.last && tail.closes) {
    style.setProperty('--tail-closes', '1');
  }
  if (at.joins) {
    style.setProperty('--tail-joins', '1');
  }
  return gap;
};

// Say how far back from its letter, in em, the tail of the letter before
// ends.
export const layGap = (gap: HTMLElement, back: number): void => {
  gap.style.setProperty(
    '--tail-back',
    `calc(${back.toFixed(3)}em + var(--word-loosen, 0em))`,
  );
};

// Open the gap where the tail hangs now. A letter leans by `angle` degrees
// about its foot, which rests `lift` em above the rule, and that takes its
// tail along the rule. A letter `raised` pixels above the rule keeps its
// gap for as long as its tail still reaches the rule, as it does in the
// small hop of a word that locks.
export const openGap = (
  gap: HTMLElement,
  angle: number,
  lift: number,
  raised: number,
): void => {
  const swing = -Math.sin(angle * RADIANS);
  const { style } = gap;
  style.visibility = '';
  if (raised > 0) {
    style.setProperty('--tail-raised', `${raised.toFixed(1)}px`);
  } else {
    style.removeProperty('--tail-raised');
  }
  style.setProperty(
    '--tail-shift',
    `calc(${(swing * lift).toFixed(3)}em + ${(swing / 2).toFixed(3)} * var(--rule-shelf))`,
  );
};

// A hollow letter's tail is wider by its outline, and so is the gap for it.
export const widenGap = (gap: HTMLElement, hollow: boolean): void => {
  gap.classList.toggle('tail-gap-hollow', hollow);
};

// Close the gap: its letter is in flight, and the rule is whole.
export const closeGap = (gap: HTMLElement): void => {
  gap.style.visibility = 'hidden';
};
