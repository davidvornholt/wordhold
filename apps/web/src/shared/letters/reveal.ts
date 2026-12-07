import { compareAnswer } from './compare';
import { prefersReducedMotion, wake } from './engine';
import type { Fall } from './fall';
import { throwLetter } from './fall';
import { startFlight } from './flight';
import type { Hold } from './hold';
import { fittedSize } from './line-size';
import type { Glyph } from './metrics';
import { glyphOf } from './metrics';
import type { WordBody } from './word';
import { createWord, wordFontSize } from './word';
import { hollowLetters } from './word-moves';

// A missed answer gives way to the right word: the typed letters that were
// wrong tip over and fall, those that were right move to their places in
// the right word, and the letters that were missing drop in hollow.

export type Reveal = {
  // The element the right word is built in. It stands where the typed
  // answer stood: on the same line, from the same left edge.
  readonly element: HTMLElement;
  // The line both the typed answer and the right word are sized by.
  readonly line: HTMLElement;
  // What was typed, or nothing when the card was given up.
  readonly typed: string;
  readonly right: string;
  readonly hold: Hold;
  // Where wrong letters fall. Without it they are simply gone.
  readonly fall: Fall | undefined;
};

type Stood = {
  readonly character: string;
  readonly glyph: Glyph;
  // The letter's left edge in the window.
  readonly left: number;
};

type TypedAnswer = {
  readonly size: number;
  readonly baseline: number;
  // The typed letters by their place in the text.
  readonly letters: ReadonlyMap<number, Stood>;
};

// Where each typed letter stood. The line drew the answer as text, so it is
// set once more as that text, unseen, and asked where it draws each letter.
// Letters built by the engine would stand a little elsewhere, and far
// elsewhere after a space.
const measureTyped = (
  element: HTMLElement,
  line: HTMLElement,
  typed: string,
): TypedAnswer => {
  const size = fittedSize(line, typed, 'typed');
  const scratch = document.createElement('span');
  scratch.className = 'typed-text';
  scratch.textContent = typed;
  scratch.style.cssText = `position:absolute;left:0;bottom:0;visibility:hidden;font-size:${size}px;line-height:var(--word-line,0.66)`;
  (element.parentElement ?? element).append(scratch);
  const text = scratch.firstChild;
  const drawn = document.createRange();
  const letters = new Map<number, Stood>();
  // A character's place among the characters, and among the units of the
  // text, which differ after one that takes two units.
  let unit = 0;
  for (const [index, character] of [...typed].entries()) {
    if (text && character !== ' ') {
      drawn.setStart(text, unit);
      drawn.setEnd(text, unit + character.length);
      letters.set(index, {
        character,
        glyph: glyphOf(character),
        left: drawn.getBoundingClientRect().left,
      });
    }
    unit += character.length;
  }
  const baseline = scratch.getBoundingClientRect().bottom;
  scratch.remove();
  return { size, baseline, letters };
};

const SECONDS_BETWEEN_THROWS = 0.04;

const throwWrong = (
  fall: Fall,
  typed: TypedAnswer,
  dropped: ReadonlyArray<number>,
): void => {
  const layer = fall.layer.getBoundingClientRect();
  let thrown = 0;
  for (const index of dropped) {
    const stood = typed.letters.get(index);
    if (stood) {
      throwLetter(fall, {
        character: stood.character,
        glyph: stood.glyph,
        angle: 0,
        size: typed.size,
        left: stood.left - layer.left,
        baseline: typed.baseline - layer.top,
        delay: thrown * SECONDS_BETWEEN_THROWS,
      });
      thrown += 1;
    }
  }
};

// The right word with the letters that were missing drawn hollow, as it
// stands once every motion is over.
export const standMissed = (
  element: HTMLElement,
  right: string,
  hold: Hold,
  kept: ReadonlySet<number>,
): WordBody => {
  const word = createWord(element, right, hold);
  hollowLetters(word, (letter) => !kept.has(letter.index));
  return word;
};

// Which letters of the right word the typed answer had.
export const keptLetters = (typed: string, right: string): Set<number> =>
  new Set(
    typed === '' ? [] : compareAnswer(typed, right).kept.map((pair) => pair[1]),
  );

// The letters chosen fall onto the rule one after another, once the letters
// that were wrong have begun to fall.
const dropIn = (word: WordBody, which: (index: number) => boolean): void => {
  const size = wordFontSize(word);
  let dropped = 0;
  for (const letter of word.letters) {
    if (which(letter.index) && !prefersReducedMotion()) {
      letter.y = -0.5 * size;
      letter.fallSpeed = 0;
      letter.delay = 0.13 + dropped * 0.045;
      letter.element.style.visibility = 'hidden';
      dropped += 1;
    }
  }
  wake(word);
};

export const revealMissed = ({
  element,
  line,
  typed,
  right,
  hold,
  fall,
}: Reveal): WordBody => {
  if (typed === '') {
    const word = standMissed(element, right, hold, new Set());
    dropIn(word, () => true);
    return word;
  }
  const answer = measureTyped(element, line, typed);
  const comparison = compareAnswer(typed, right);
  if (fall) {
    throwWrong(fall, answer, comparison.dropped);
  }
  const from = new Map(
    comparison.kept.map(([typedIndex, rightIndex]) => [rightIndex, typedIndex]),
  );
  const word = standMissed(element, right, hold, new Set(from.keys()));
  const size = wordFontSize(word);
  // Where the word begins. Its letters may not begin there yet: the text
  // that kept their room goes once they are built (word-ghost).
  const start =
    (element.offsetParent ?? element).getBoundingClientRect().left -
    element.offsetLeft;
  for (const letter of word.letters) {
    const stood = answer.letters.get(from.get(letter.index) ?? -1);
    if (stood) {
      const { centerX, centerY } = letter.glyph;
      startFlight(letter, {
        x:
          stood.left +
          centerX * answer.size -
          (start + letter.element.offsetLeft + centerX * size),
        y: -centerY * (answer.size - size),
        scale: answer.size / size,
        duration: 0.14,
        gravity: 0,
        visible: true,
      });
    }
  }
  dropIn(word, (index) => !from.has(index));
  return word;
};
