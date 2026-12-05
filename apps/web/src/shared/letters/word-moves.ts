import { GRAVITY, prefersReducedMotion, wake } from './engine';
import type { Hold } from './hold';
import { HOLDS } from './hold';
import { clamp, seededRandom } from './random';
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

// Draw letters hollow: missed, or not sure.
export const hollowLetters = (
  word: WordBody,
  which: (letter: WordLetter) => boolean,
): void => {
  for (const letter of word.letters) {
    if (which(letter)) {
      letter.hollow = true;
      letter.element.classList.add('letter-hollow');
    }
  }
};

// The hollow letters fill, each with a small rock.
export const fillLetters = (word: WordBody): void => {
  for (const letter of word.letters) {
    if (letter.hollow) {
      letter.hollow = false;
      letter.element.classList.remove('letter-hollow');
      letter.spin += (letter.index % 2 === 1 ? 1 : -1) * 34;
    }
  }
  word.settling = 1;
  wake(word);
};
