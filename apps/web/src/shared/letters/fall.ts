import type { Body } from './engine';
import { GRAVITY, retire, wake } from './engine';
import { middleOrigin } from './flight';
import type { Glyph } from './metrics';
import type { Box } from './pile';
import { newFloor, raise, settle, stemSide } from './pile';
import type { Random } from './random';
import { clamp, hashSeed, seededRandom } from './random';

// Letters that were wrong: each tips over its foot, falls and stays lying
// on the floor, on top of those that fell before it.

type Pose = {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
};

type FallingLetter = {
  readonly element: HTMLElement;
  readonly box: Box;
  // Where the middle of the letter stood, from the layer's top left corner.
  readonly startX: number;
  readonly startY: number;
  // The foot the letter tips over, from its middle.
  readonly footX: number;
  readonly footY: number;
  readonly direction: number;
  readonly random: Random;
  phase: 'tipping' | 'falling' | 'landing' | 'lying';
  delay: number;
  x: number;
  y: number;
  angle: number;
  spin: number;
  speedX: number;
  speedY: number;
  landingFrom: Pose | undefined;
  landingAt: Pose | undefined;
  landingFor: number;
};

export type Fall = Body & {
  // The layer the letters fall in, and the rule they come to lie on.
  readonly layer: HTMLElement;
  readonly floorElement: HTMLElement;
  // Room kept free at both ends of the floor.
  readonly margin: number;
  letters: Array<FallingLetter>;
  floor: Float32Array;
  floorY: number;
  width: number;
  thrown: number;
};

// A letter that stood: what it is, where it stood and how it leaned.
export type Thrown = {
  readonly character: string;
  readonly glyph: Glyph;
  readonly angle: number;
  readonly size: number;
  // The letter's left edge and its baseline, from the layer's top left.
  readonly left: number;
  readonly baseline: number;
  readonly delay: number;
};

const RADIANS = Math.PI / 180;
const TALL = 1.12;
const LANDING_SECONDS = 0.12;
const FADE_MILLISECONDS = 220;

const isTall = (box: Box): boolean => box.height > box.width * TALL;

const paint = (letter: FallingLetter): void => {
  letter.element.style.transform = `translate(${letter.x.toFixed(1)}px,${letter.y.toFixed(1)}px) rotate(${letter.angle.toFixed(2)}deg)`;
};

// Turning about its foot moves the middle of the letter.
const tip = (letter: FallingLetter): void => {
  const cosine = Math.cos(letter.angle * RADIANS);
  const sine = Math.sin(letter.angle * RADIANS);
  letter.x = letter.footX - (letter.footX * cosine - letter.footY * sine);
  letter.y = letter.footY - (letter.footX * sine + letter.footY * cosine);
};

// The nearest way of lying flat: a tall letter on its side.
const lyingAngle = (box: Box, angle: number): number => {
  const quarter = isTall(box) ? 90 : 0;
  return Math.round((angle - quarter) / 180) * 180 + quarter;
};

// Find the letter a place to lie near where it came down.
const land = (
  fall: Fall,
  letter: FallingLetter,
  x: number,
  degrees: number,
): Pose => {
  const { box } = letter;
  const longest = Math.max(box.width, box.height);
  const half = longest / 2 + fall.margin;
  const stride = longest * 0.55;
  let best = settle(fall.floor, box, clamp(x, half, fall.width - half), 0);
  let bestCost = Number.POSITIVE_INFINITY;
  for (let attempt = 0; attempt < 13; attempt += 1) {
    const away = Math.ceil(attempt / 2) * stride;
    const resting = settle(
      fall.floor,
      box,
      clamp(x + (attempt % 2 === 1 ? away : -away), half, fall.width - half),
      degrees * RADIANS,
    );
    const cost = resting.top + away * 0.12 + (resting.stable ? 0 : 1e4);
    if (cost < bestCost) {
      best = resting;
      bestCost = cost;
    }
  }
  raise(fall.floor, box, best);
  return {
    x: best.x - letter.startX,
    y: fall.floorY - best.middle - letter.startY,
    angle: best.angle / RADIANS,
  };
};

const stepTipping = (
  fall: Fall,
  letter: FallingLetter,
  seconds: number,
): void => {
  const beforeX = letter.x;
  const beforeY = letter.y;
  letter.spin +=
    letter.direction *
    (1900 + 5200 * Math.abs(Math.sin(letter.angle * RADIANS))) *
    seconds;
  letter.angle += letter.spin * seconds;
  tip(letter);
  if (Math.abs(letter.angle) <= 34) {
    return;
  }
  letter.phase = 'falling';
  letter.speedX =
    ((letter.x - beforeX) / seconds) * 0.5 +
    letter.direction * (50 + 150 * letter.random());
  letter.speedY = Math.max(0, (letter.y - beforeY) / seconds);
  const drop = Math.max(60, fall.floorY - letter.startY - letter.y);
  const turn = letter.direction * (isTall(letter.box) ? 90 : 180);
  letter.spin = clamp(
    (turn - letter.angle) / Math.sqrt((2 * drop) / GRAVITY),
    -1100,
    1100,
  );
};

// How high the floor is under a letter at this place and angle.
const floorUnder = (fall: Fall, middleX: number, halfWidth: number): number => {
  const from = Math.max(0, Math.floor((middleX - halfWidth) / 2));
  const to = Math.min(
    fall.floor.length - 1,
    Math.ceil((middleX + halfWidth) / 2),
  );
  let highest = 0;
  for (let column = from; column <= to; column += 1) {
    highest = Math.max(highest, fall.floor[column] ?? 0);
  }
  return highest;
};

const stepFalling = (
  fall: Fall,
  letter: FallingLetter,
  seconds: number,
): void => {
  letter.speedY += GRAVITY * seconds;
  letter.x += letter.speedX * seconds;
  letter.y += letter.speedY * seconds;
  letter.angle += letter.spin * seconds;
  const { box } = letter;
  const cosine = Math.abs(Math.cos(letter.angle * RADIANS));
  const sine = Math.abs(Math.sin(letter.angle * RADIANS));
  const halfWidth = (box.width * cosine + box.height * sine) / 2;
  const halfHeight = (box.width * sine + box.height * cosine) / 2;
  const middleX = letter.startX + letter.x;
  const lowest = letter.startY + letter.y + halfHeight;
  if (lowest < fall.floorY - floorUnder(fall, middleX, halfWidth)) {
    return;
  }
  letter.landingFrom = { x: letter.x, y: letter.y, angle: letter.angle };
  letter.landingAt = land(fall, letter, middleX, lyingAngle(box, letter.angle));
  letter.landingFor = 0;
  letter.phase = 'landing';
};

const stepLanding = (letter: FallingLetter, seconds: number): void => {
  const from = letter.landingFrom;
  const to = letter.landingAt;
  if (!(from && to)) {
    letter.phase = 'lying';
    return;
  }
  letter.landingFor += seconds;
  const linear = Math.min(1, letter.landingFor / LANDING_SECONDS);
  const eased = 1 - (1 - linear) * (1 - linear);
  letter.x = from.x + (to.x - from.x) * eased;
  letter.y = from.y + (to.y - from.y) * eased;
  letter.angle = from.angle + (to.angle - from.angle) * eased;
  if (linear >= 1) {
    letter.phase = 'lying';
  }
};

const stepLetter = (
  fall: Fall,
  letter: FallingLetter,
  seconds: number,
): void => {
  if (letter.phase === 'lying') {
    return;
  }
  if (letter.delay > 0) {
    letter.delay -= seconds;
    return;
  }
  if (letter.phase === 'tipping') {
    stepTipping(fall, letter, seconds);
  } else if (letter.phase === 'falling') {
    stepFalling(fall, letter, seconds);
  } else {
    stepLanding(letter, seconds);
  }
};

// Under reduced motion a wrong letter lies on the floor at once.
const restFall = (fall: Fall): void => {
  for (const letter of fall.letters) {
    if (letter.phase !== 'lying') {
      const pose =
        letter.landingAt ??
        land(
          fall,
          letter,
          letter.startX + letter.direction * (40 + 70 * letter.random()),
          letter.direction * (isTall(letter.box) ? 90 : 180),
        );
      letter.x = pose.x;
      letter.y = pose.y;
      letter.angle = pose.angle;
      letter.phase = 'lying';
      paint(letter);
    }
  }
};

export const createFall = (
  layer: HTMLElement,
  floorElement: HTMLElement,
  margin: number,
): Fall => {
  const fall: Fall = {
    layer,
    floorElement,
    margin,
    letters: [],
    floor: newFloor(0),
    floorY: 0,
    width: 0,
    thrown: 0,
    awake: false,
    step: (seconds) => {
      for (const letter of fall.letters) {
        stepLetter(fall, letter, seconds);
      }
    },
    paint: () => {
      for (const letter of fall.letters) {
        paint(letter);
      }
    },
    isResting: () => fall.letters.every((letter) => letter.phase === 'lying'),
    rest: () => restFall(fall),
  };
  return fall;
};

// Which way a letter falls: over its stem, the way it leaned, or in turn.
const directionOf = (fall: Fall, thrown: Thrown): number => {
  const stem = stemSide(thrown.character);
  if (stem !== 0) {
    return stem;
  }
  if (Math.abs(thrown.angle) > 0.6) {
    return Math.sign(thrown.angle);
  }
  return fall.thrown % 2 === 1 ? 1 : -1;
};

// Let a letter that stood fall to the floor.
export const throwLetter = (fall: Fall, thrown: Thrown): void => {
  const bounds = fall.layer.getBoundingClientRect();
  const floor = newFloor(bounds.width);
  if (fall.floor.length !== floor.length) {
    fall.floor = floor;
  }
  fall.floorY = fall.floorElement.getBoundingClientRect().top - bounds.top;
  fall.width = bounds.width;
  const { glyph, size } = thrown;
  const element = document.createElement('i');
  element.className = 'letter letter-loose';
  element.textContent = thrown.character;
  element.style.fontSize = `${size}px`;
  element.style.left = `${thrown.left.toFixed(1)}px`;
  element.style.bottom = `${(bounds.height - thrown.baseline).toFixed(1)}px`;
  element.style.transformOrigin = middleOrigin(glyph);
  fall.layer.append(element);
  const direction = directionOf(fall, thrown);
  const foot = direction > 0 ? glyph.footRight : glyph.footLeft;
  const letter: FallingLetter = {
    element,
    box: {
      character: thrown.character,
      width: glyph.width * size,
      height: glyph.height * size,
    },
    startX: thrown.left + glyph.centerX * size,
    startY: thrown.baseline - glyph.centerY * size,
    footX: (foot - glyph.centerX) * size,
    footY: (glyph.centerY - glyph.footLift) * size,
    direction,
    random: seededRandom(hashSeed(thrown.character) + fall.thrown * 31 + 7),
    phase: 'tipping',
    delay: thrown.delay,
    x: 0,
    y: 0,
    angle: thrown.angle,
    spin: direction * 80,
    speedX: 0,
    speedY: 0,
    landingFrom: undefined,
    landingAt: undefined,
    landingFor: 0,
  };
  fall.thrown += 1;
  fall.letters.push(letter);
  tip(letter);
  paint(letter);
  wake(fall);
};

// Sweep the floor: the fallen letters fade and are gone.
export const clearFall = (fall: Fall): void => {
  retire(fall);
  for (const letter of fall.letters) {
    letter.phase = 'lying';
    letter.element.style.opacity = '0';
    setTimeout(() => letter.element.remove(), FADE_MILLISECONDS);
  }
  fall.letters = [];
  fall.floor.fill(0);
};
