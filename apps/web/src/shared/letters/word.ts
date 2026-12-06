import type { Body } from './engine';
import { GRAVITY, retire } from './engine';
import type { Mover } from './flight';
import { endFlight, paintFlight, stepFlight } from './flight';
import type { Hold } from './hold';
import { HOLDS } from './hold';
import type { Tail } from './ink';
import { tailOf } from './ink';
import { chooseLeans } from './lean';
import { glyphOf, kerningOf, SPACE } from './metrics';
import { hashSeed } from './random';
import { closeGap, createGap, layGap, openGap } from './tail-gap';

// A standing word: single letters on a rule. How firmly they stand is the
// hold of the word. Each letter is a spring about the point its foot rests
// on, coupled to its neighbors, so a push runs along the word.

export type WordLetter = Mover & {
  readonly character: string;
  // The letter's place in the text, spaces counted.
  readonly index: number;
  // Room before the letter: the spaces that precede it and its kerning.
  readonly gap: number;
  // The letter's tail below the baseline, and the gap the rule leaves for it.
  readonly tail: Tail | undefined;
  readonly tailGap: HTMLElement | undefined;
  // Degrees the letter stands at when at rest, and its angle now.
  lean: number;
  angle: number;
  // Seconds until the letter starts to move.
  delay: number;
  kick: number;
  // Straightens in the air, as a word does that locks.
  straightens: boolean;
  hollow: boolean;
};

export type WordBody = Body & {
  readonly element: HTMLElement;
  readonly text: string;
  readonly letters: ReadonlyArray<WordLetter>;
  readonly seed: number;
  readonly compact: boolean;
  hold: Hold;
  // Above one while the letters land, so they settle sooner.
  settling: number;
  resting: boolean;
};

export type WordOptions = {
  // What the choice of leaning letters follows from; the text by default.
  readonly seed?: string;
  // A word set small: fewer kinds of letters lean, and those further.
  readonly compact?: boolean;
};

const RADIANS = Math.PI / 180;
const SWING_LIMIT = 17;
const SWING_PAST_LEAN = 4;

// The gap for a letter's tail is open while the tail reaches the rule: the
// letter stands on it, or is raised above it by less than its tail hangs
// under it.
const paintGap = (letter: WordLetter): void => {
  if (!letter.tailGap) {
    return;
  }
  if (letter.flight) {
    closeGap(letter.tailGap);
  } else {
    openGap(
      letter.tailGap,
      letter.angle,
      letter.glyph.footLift,
      Math.max(0, -letter.y),
    );
  }
};

const paintLetter = (letter: WordLetter): void => {
  paintGap(letter);
  if (letter.flight) {
    paintFlight(letter, letter.flight);
    return;
  }
  const { style } = letter.element;
  const { glyph } = letter;
  const side = letter.angle >= 0 ? 1 : -1;
  if (letter.pivot !== side) {
    letter.pivot = side;
    const foot = side > 0 ? glyph.footRight : glyph.footLeft;
    style.transformOrigin = `${foot.toFixed(3)}em calc(100% - ${glyph.footLift.toFixed(3)}em)`;
  }
  const moved =
    letter.x === 0 && letter.y === 0
      ? ''
      : `translate(${letter.x.toFixed(1)}px,${letter.y.toFixed(1)}px) `;
  const turned =
    letter.angle === 0 ? '' : `rotate(${letter.angle.toFixed(2)}deg)`;
  style.transform = `${moved}${turned}` || 'none';
};

// Set every letter's lean and the room before it. Two letters that lean
// apart at the top need more room between them, or they would touch.
export const layoutWord = (word: WordBody, instant: boolean): void => {
  const spring = HOLDS[word.hold];
  const leans =
    spring.lean > 0
      ? chooseLeans(
          word.letters.map((letter) => letter.character),
          word.seed,
          { strong: spring.lean > 6, compact: word.compact },
        )
      : undefined;
  let before: WordLetter | undefined;
  for (const [position, letter] of word.letters.entries()) {
    letter.lean = leans?.get(position) ?? 0;
    let room = letter.gap;
    if (before) {
      const spread =
        Math.sin(before.lean * RADIANS) - Math.sin(letter.lean * RADIANS);
      room +=
        spring.tracking +
        Math.max(0, spread) *
          Math.min(before.glyph.top, letter.glyph.top) *
          0.62;
    }
    letter.element.style.marginLeft = before
      ? `calc(${room.toFixed(4)}em + var(--word-loosen, 0em))`
      : `${room.toFixed(4)}em`;
    if (letter.tailGap && before?.tail) {
      layGap(letter.tailGap, before.tail.after + room);
    }
    if (instant) {
      letter.angle = letter.lean;
      letter.spin = 0;
    }
    paintLetter(letter);
    before = letter;
  }
};

const stepDrop = (letter: WordLetter, seconds: number): void => {
  letter.fallSpeed += GRAVITY * seconds;
  letter.y += letter.fallSpeed * seconds;
  if (letter.straightens) {
    letter.angle += (letter.lean - letter.angle) * Math.min(1, seconds * 45);
  }
  if (letter.y < 0) {
    return;
  }
  letter.y = 0;
  letter.fallSpeed = 0;
  letter.spin += letter.kick;
  if (letter.straightens) {
    letter.straightens = false;
    letter.angle = letter.lean;
    letter.spin = 0;
  }
};

// How far a neighbor is from its rest, if it stands and can pull.
const pullOf = (neighbor: WordLetter | undefined, own: number): number =>
  neighbor && !neighbor.flight && neighbor.y === 0 && neighbor.delay <= 0
    ? neighbor.angle - neighbor.lean
    : own;

// Swing one standing letter. True when it has come to rest.
const stepSwing = (
  word: WordBody,
  position: number,
  letter: WordLetter,
  seconds: number,
): boolean => {
  const spring = HOLDS[word.hold];
  const offset = letter.angle - letter.lean;
  const pull =
    pullOf(word.letters[position - 1], offset) +
    pullOf(word.letters[position + 1], offset) -
    2 * offset;
  letter.spin +=
    (-spring.stiffness * offset -
      spring.damping * word.settling * letter.spin +
      spring.coupling * pull) *
    seconds;
  letter.angle += letter.spin * seconds;
  // No letter swings further than this. One that stands leaning far
  // already may swing a little beyond its lean.
  const limit = Math.max(SWING_LIMIT, Math.abs(letter.lean) + SWING_PAST_LEAN);
  if (Math.abs(letter.angle) > limit) {
    letter.angle = Math.sign(letter.angle) * limit;
    letter.spin *= -0.2;
  }
  return (
    Math.abs(letter.angle - letter.lean) <= 0.1 && Math.abs(letter.spin) <= 2
  );
};

const stepLetter = (
  word: WordBody,
  position: number,
  letter: WordLetter,
  seconds: number,
): boolean => {
  if (letter.flight) {
    const { toAngle } = letter.flight;
    if (stepFlight(letter, letter.flight, seconds)) {
      letter.angle = toAngle;
      letter.pivot = 0;
    }
    return false;
  }
  if (letter.delay > 0) {
    letter.delay -= seconds;
    if (letter.delay <= 0) {
      letter.element.style.visibility = '';
    }
    return false;
  }
  if (letter.y < 0) {
    stepDrop(letter, seconds);
    return false;
  }
  return stepSwing(word, position, letter, seconds);
};

const stepWord = (word: WordBody, seconds: number): void => {
  let resting = true;
  for (const [position, letter] of word.letters.entries()) {
    if (!stepLetter(word, position, letter, seconds)) {
      resting = false;
    }
  }
  word.resting = resting;
  if (resting) {
    for (const letter of word.letters) {
      letter.angle = letter.lean;
      letter.spin = 0;
    }
  }
};

export const restWord = (word: WordBody): void => {
  for (const letter of word.letters) {
    if (letter.flight) {
      endFlight(letter, letter.flight);
    }
    letter.x = 0;
    letter.y = 0;
    letter.fallSpeed = 0;
    letter.delay = 0;
    letter.straightens = false;
    letter.angle = letter.lean;
    letter.spin = 0;
    letter.pivot = 0;
    letter.element.style.visibility = '';
    paintLetter(letter);
  }
  word.resting = true;
};

const buildLetters = (
  element: HTMLElement,
  text: string,
): Array<WordLetter> => {
  const letters: Array<WordLetter> = [];
  const characters = [...text];
  const last = characters.length - 1;
  let spaces = 0;
  let before = '';
  // The letter before, across any spaces, has a tail that ends near this one.
  let closes = false;
  for (const [index, character] of characters.entries()) {
    if (character === ' ') {
      spaces += SPACE;
      before = '';
    } else {
      const letterElement = document.createElement('i');
      letterElement.className = 'letter';
      letterElement.textContent = character;
      const glyph = glyphOf(character);
      const tail = tailOf(character);
      const tailGap = tail
        ? createGap(tail, glyph.advance, {
            first: index === 0,
            last: index === last,
            joins: closes && tail.opens,
          })
        : undefined;
      closes = tail?.closes === true;
      element.append(letterElement, ...(tailGap ? [tailGap] : []));
      letters.push({
        element: letterElement,
        glyph,
        tail,
        tailGap,
        character,
        index,
        gap: spaces + kerningOf(before, character),
        flight: undefined,
        x: 0,
        y: 0,
        fallSpeed: 0,
        spin: 0,
        pivot: 0,
        lean: 0,
        angle: 0,
        delay: 0,
        kick: 0,
        straightens: false,
        hollow: false,
      });
      spaces = 0;
      before = character;
    }
  }
  return letters;
};

// Stand a word in an element. The element holds nothing but the letters and
// the gaps for their tails, and is hidden from assistive technology: the
// word's text is given beside it by whoever calls.
export const createWord = (
  element: HTMLElement,
  text: string,
  hold: Hold,
  options: WordOptions = {},
): WordBody => {
  element.replaceChildren();
  const word: WordBody = {
    element,
    text,
    letters: buildLetters(element, text),
    seed: hashSeed(options.seed ?? (text || 'x')),
    compact: options.compact === true,
    hold,
    settling: 1,
    resting: true,
    awake: false,
    step: (seconds) => stepWord(word, seconds),
    paint: () => {
      for (const letter of word.letters) {
        paintLetter(letter);
      }
    },
    isResting: () => word.resting,
    rest: () => restWord(word),
  };
  element.dataset.hold = hold;
  layoutWord(word, true);
  return word;
};

export const removeWord = (word: WordBody): void => {
  retire(word);
  word.element.replaceChildren();
};

export const wordFontSize = (word: WordBody): number =>
  Number.parseFloat(getComputedStyle(word.element).fontSize);

// Stand every letter exactly where a text node draws its character. The
// letters are spaced by what was measured at a large size, and at a small
// size a browser may round the widths of letters, so they would stand a
// fraction of a pixel beside text they take over from.
export const standWhereDrawn = (word: WordBody, text: Node): void => {
  const drawn = document.createRange();
  let edge = word.element.getBoundingClientRect().left;
  for (const letter of word.letters) {
    drawn.setStart(text, letter.index);
    drawn.setEnd(text, letter.index + 1);
    const { left } = drawn.getBoundingClientRect();
    letter.element.style.marginLeft = `${(left - edge).toFixed(3)}px`;
    edge = left + letter.element.getBoundingClientRect().width;
  }
};
