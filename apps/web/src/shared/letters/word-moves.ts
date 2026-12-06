import { GRAVITY, prefersReducedMotion, wake } from './engine';
import { startFlight } from './flight';
import type { Hold } from './hold';
import { HOLDS } from './hold';
import { clamp, seededRandom } from './random';
import { widenGap } from './tail-gap';
import type { WordBody, WordLetter } from './word';
import { layoutWord, restWord, wordFontSize } from './word';

// What a standing word can be made to do: stand more or less firmly, lock,
// drop onto its rule, take a push, and show letters hollow.

const HARDEST_PUSH = 190;

const changeHold = (word: WordBody, hold: Hold): void => {
  word.hold = hold;
  word.element.dataset.hold = hold;
  word.settling = 1;
  layoutWord(word, false);
};

// Change how firmly the word stands; the letters swing to their new places.
export const setHold = (word: WordBody, hold: Hold): void => {
  changeHold(word, hold);
  wake(word);
};

// Lock: one after another the letters hop, straighten in the air and land
// tight.
export const lockWord = (word: WordBody, hold: Hold): void => {
  changeHold(word, hold);
  if (prefersReducedMotion()) {
    restWord(word);
    return;
  }
  const speed = Math.sqrt(2 * GRAVITY * 0.05 * wordFontSize(word));
  const stagger = Math.min(0.012, 0.13 / Math.max(1, word.letters.length));
  for (const [position, letter] of word.letters.entries()) {
    letter.delay = position * stagger + 1e-4;
    letter.y = -0.01;
    letter.fallSpeed = -speed;
    letter.kick = 0;
    letter.straightens = true;
  }
  wake(word);
};

export type DropIn = {
  // Seconds before the first letter falls, and between two letters.
  readonly delay: number;
  readonly stagger: number;
  // How far the letters fall, in em.
  readonly height: number;
  // How hard a letter rocks when it lands, scaled by the word's hold.
  readonly kick: number;
};

// The letters fall onto the rule one after another.
export const dropWordIn = (word: WordBody, drop: DropIn): void => {
  if (prefersReducedMotion()) {
    return;
  }
  const size = wordFontSize(word);
  const random = seededRandom(word.seed + 5);
  const { gain } = HOLDS[word.hold];
  for (const [position, letter] of word.letters.entries()) {
    letter.y = -drop.height * size * (0.85 + 0.3 * random());
    letter.fallSpeed = 0;
    letter.delay = drop.delay + position * drop.stagger + 1e-4;
    letter.kick = (random() < 0.5 ? -1 : 1) * drop.kick * gain;
    letter.element.style.visibility = 'hidden';
  }
  word.settling = 2.4;
  wake(word);
};

// Push one letter. A word that holds takes no push.
export const pushLetter = (
  word: WordBody,
  position: number,
  velocity: number,
): void => {
  const letter = word.letters[position];
  const { gain } = HOLDS[word.hold];
  if (!letter || gain === 0 || prefersReducedMotion()) {
    return;
  }
  letter.spin = clamp(
    letter.spin + velocity * gain,
    -HARDEST_PUSH,
    HARDEST_PUSH,
  );
  word.settling = 1;
  wake(word);
};

export const pushWord = (word: WordBody, strength: number): void => {
  const random = seededRandom(word.seed + 77);
  for (const position of word.letters.keys()) {
    const direction = random() < 0.5 ? -1 : 1;
    pushLetter(word, position, direction * (70 + 80 * random()) * strength);
  }
};

// A pointer passing at this place pushes the letters near it.
export const pushWordAt = (
  word: WordBody,
  clientX: number,
  speed: number,
): void => {
  if (HOLDS[word.hold].gain === 0) {
    return;
  }
  const size = wordFontSize(word);
  const { left } = word.element.getBoundingClientRect();
  const reach = 0.62 * size;
  for (const [position, letter] of word.letters.entries()) {
    const distance = Math.abs(
      left + letter.element.offsetLeft + letter.glyph.centerX * size - clientX,
    );
    if (distance < reach) {
      pushLetter(
        word,
        position,
        clamp(speed, -2.2, 2.2) * 62 * (1 - distance / reach),
      );
    }
  }
};

// How high a word hops, in em, for how many seconds it is in the air, and
// how hard its letters rock when they land, scaled by the word's hold. The
// hop is slower than a fall is here, so that it reads as a jump and not as a
// twitch.
const HOP_HEIGHT = 0.4;
const HOP_SECONDS = 0.24;
const HOP_KICK = 45;

const isOffRule = (letter: WordLetter): boolean =>
  letter.flight !== undefined || letter.y < 0 || letter.delay > 0;

// The whole word hops: its letters leave the rule together, straighten in
// the air and land together. They all rock the same way from the landing,
// to the right when `sway` is above zero, so the word sways as one instead
// of trembling. A word that holds does not hop, and neither does one with a
// letter in the air.
export const hopWord = (word: WordBody, sway: number): void => {
  const { gain } = HOLDS[word.hold];
  if (gain === 0 || prefersReducedMotion() || word.letters.some(isOffRule)) {
    return;
  }
  const height = HOP_HEIGHT * wordFontSize(word);
  const random = seededRandom(word.seed + 31);
  for (const letter of word.letters) {
    // Thrown from its own place, a letter is back on it when the flight
    // ends, and under this gravity it is `height` high halfway.
    startFlight(letter, {
      x: 0,
      y: 0,
      angle: letter.angle,
      toAngle: letter.lean,
      duration: HOP_SECONDS,
      gravity: (8 * height) / HOP_SECONDS ** 2,
      kick: Math.sign(sway) * HOP_KICK * gain * (0.7 + 0.3 * random()),
      visible: true,
    });
  }
  word.settling = 1;
  wake(word);
};

// Draw letters hollow: missed, or not sure.
export const hollowLetters = (
  word: WordBody,
  which: (letter: WordLetter) => boolean,
): void => {
  for (const letter of word.letters) {
    if (which(letter)) {
      letter.hollow = true;
      letter.element.classList.add('letter-hollow');
      if (letter.tailGap) {
        widenGap(letter.tailGap, true);
      }
    }
  }
};

// The hollow letters fill, each with a small rock.
export const fillLetters = (word: WordBody): void => {
  for (const letter of word.letters) {
    if (letter.hollow) {
      letter.hollow = false;
      letter.element.classList.remove('letter-hollow');
      if (letter.tailGap) {
        widenGap(letter.tailGap, false);
      }
      letter.spin += (letter.index % 2 === 1 ? 1 : -1) * 34;
    }
  }
  word.settling = 1;
  wake(word);
};
