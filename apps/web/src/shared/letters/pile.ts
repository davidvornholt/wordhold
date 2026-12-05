import type { Random } from './random';
import { seededRandom } from './random';

// Loose letters: a pile that rests. Each letter is the box of its ink. It
// is set down where it comes to lie lowest and tips until it is carried on
// both sides of its middle, so every letter rests on the floor or on other
// letters and none covers another. The floor is a row of columns, each as
// high as what already lies in it. Lengths are in pixels, angles in radians.

export type Box = {
  readonly width: number;
  readonly height: number;
  readonly character: string;
};

export type Resting = {
  readonly x: number;
  readonly angle: number;
  // How high the middle of the box lies above the floor.
  readonly middle: number;
  readonly top: number;
  // The outermost columns that carry the box.
  readonly carriedFrom: number;
  readonly carriedTo: number;
  // Carried on both sides of its middle.
  readonly stable: boolean;
};

export type PileStyle = {
  // How many places are tried for each letter.
  readonly tries?: number;
  // How strongly letters are drawn to the middle of the floor.
  readonly peak?: number;
  // A heap on a narrow footprint: letters may lean against each other, and
  // none lies the right way up, as an upright letter would read as one
  // that holds.
  readonly heaped?: boolean;
};

export const COLUMN = 2;
const FAR = 1e9;
const UNSTABLE_COST = 1e4;

export const newFloor = (width: number): Float32Array =>
  new Float32Array(Math.ceil(width / COLUMN) + 2);

// The reach of a turned box above and below its middle, at a distance
// beside it.
const reachAt = (
  box: Box,
  angle: number,
  beside: number,
): readonly [number, number] | undefined => {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  let low = -FAR;
  let high = FAR;
  if (Math.abs(sine) > 1e-6) {
    const first = (-box.width / 2 - beside * cosine) / sine;
    const second = (box.width / 2 - beside * cosine) / sine;
    low = Math.max(low, Math.min(first, second));
    high = Math.min(high, Math.max(first, second));
  } else if (Math.abs(beside * cosine) > box.width / 2) {
    return;
  }
  if (Math.abs(cosine) > 1e-6) {
    const first = (-box.height / 2 + beside * sine) / cosine;
    const second = (box.height / 2 + beside * sine) / cosine;
    low = Math.max(low, Math.min(first, second));
    high = Math.min(high, Math.max(first, second));
  } else if (Math.abs(beside * sine) > box.height / 2) {
    return;
  }
  return low <= high ? [low, high] : undefined;
};

type Columns = {
  readonly from: number;
  readonly to: number;
};

const columnsUnder = (
  floor: Float32Array,
  box: Box,
  x: number,
  angle: number,
): Columns => {
  const half =
    (Math.abs(box.width * Math.cos(angle)) +
      Math.abs(box.height * Math.sin(angle))) /
    2;
  return {
    from: Math.max(0, Math.floor((x - half) / COLUMN)),
    to: Math.min(floor.length - 1, Math.ceil((x + half) / COLUMN)),
  };
};

const middleOf = (column: number): number => column * COLUMN + COLUMN / 2;

// Where a box at this place and angle comes to lie, and what carries it.
const support = (
  floor: Float32Array,
  box: Box,
  x: number,
  angle: number,
): Omit<Resting, 'stable'> => {
  const { from, to } = columnsUnder(floor, box, x, angle);
  let middle = -FAR;
  let above = 0;
  for (let column = from; column <= to; column += 1) {
    const reach = reachAt(box, angle, middleOf(column) - x);
    if (reach) {
      middle = Math.max(middle, (floor[column] ?? 0) + reach[1]);
      above = Math.max(above, -reach[0]);
    }
  }
  let carriedFrom = FAR;
  let carriedTo = -FAR;
  for (let column = from; column <= to; column += 1) {
    const at = middleOf(column);
    const reach = reachAt(box, angle, at - x);
    if (reach && (floor[column] ?? 0) + reach[1] > middle - 1.6) {
      carriedFrom = Math.min(carriedFrom, at);
      carriedTo = Math.max(carriedTo, at);
    }
  }
  return { x, angle, middle, top: middle + above, carriedFrom, carriedTo };
};

// Which way a box tips that is carried on one side of its middle only.
const tipOf = (resting: Omit<Resting, 'stable'>): number => {
  if (resting.carriedTo < resting.x - 2) {
    return 1;
  }
  return resting.carriedFrom > resting.x + 2 ? -1 : 0;
};

// Let a box tip until it is carried on both sides of its middle.
export const settle = (
  floor: Float32Array,
  box: Box,
  x: number,
  startAngle: number,
): Resting => {
  let angle = startAngle;
  let turn = (4 * Math.PI) / 180;
  let turned = 0;
  let rounds = 0;
  for (;;) {
    const resting = support(floor, box, x, angle);
    const tip = tipOf(resting);
    rounds += 1;
    if (tip === 0 || rounds > 60 || turn < 0.004) {
      return { ...resting, stable: tip === 0 || turn < 0.02 };
    }
    if (turned !== 0 && tip !== turned) {
      turn *= 0.5;
    }
    turned = tip;
    angle += tip * turn;
    if (Math.abs(angle - startAngle) > 1.75) {
      return { ...resting, stable: turn < 0.02 };
    }
  }
};

// Raise the floor by a box that has come to lie.
export const raise = (
  floor: Float32Array,
  box: Box,
  resting: Resting,
): void => {
  const { from, to } = columnsUnder(floor, box, resting.x, resting.angle);
  for (let column = from; column <= to; column += 1) {
    const reach = reachAt(box, resting.angle, middleOf(column) - resting.x);
    if (reach) {
      floor[column] = Math.max(floor[column] ?? 0, resting.middle - reach[0]);
    }
  }
};

// On its side a letter lies on its stem, not on the tip of an arm.
const STEM_LEFT = 'bhklrnmpfitBDEFHKLMNPRT';
const STEM_RIGHT = 'dqjgJ';

export const stemSide = (character: string): number => {
  if (STEM_LEFT.includes(character)) {
    return -1;
  }
  return STEM_RIGHT.includes(character) ? 1 : 0;
};

const sideOf = (character: string, random: Random): number => {
  const stem = stemSide(character);
  if (stem !== 0 && random() < 0.88) {
    return stem;
  }
  return random() < 0.5 ? 1 : -1;
};

// A loose letter comes to rest on one of its four sides, more often on a
// long one. The angle is in degrees.
const lyingAngle = (
  box: Box,
  random: Random,
  neverUpright: boolean,
): number => {
  const share = box.width / (box.width + box.height);
  const flat = (share * share) / (share * share + (1 - share) * (1 - share));
  if (random() < flat) {
    return random() < 0.7 || neverUpright ? 180 : 0;
  }
  return 90 * sideOf(box.character, random);
};

const footOf = (box: Box, resting: Resting): number =>
  resting.middle -
  (Math.abs(box.width * Math.sin(resting.angle)) +
    Math.abs(box.height * Math.cos(resting.angle))) /
    2;

export type Laying = {
  readonly floor: Float32Array;
  readonly floorWidth: number;
  readonly random: Random;
  readonly style: PileStyle;
};

// Try several places for a box and lay it where it comes to lie lowest.
export const layDown = (laying: Laying, box: Box): Resting => {
  const { floor, floorWidth, random, style } = laying;
  const half = Math.max(box.width, box.height) / 2 + 2;
  let best: Resting | undefined;
  let bestCost = FAR;
  for (let attempt = 0; attempt < (style.tries ?? 16); attempt += 1) {
    const degrees =
      lyingAngle(box, random, style.heaped === true) + (random() - 0.5) * 56;
    const x = half + random() * Math.max(1, floorWidth - 2 * half);
    const resting = settle(floor, box, x, (degrees * Math.PI) / 180);
    // On a narrow footprint what counts is how low the letter's foot comes
    // to lie, so a letter may lean against its neighbors instead of always
    // taking its flattest side.
    const cost =
      (style.heaped ? footOf(box, resting) : resting.middle) +
      Math.abs(x - floorWidth / 2) * (style.peak ?? 0.07) +
      (resting.stable ? 0 : UNSTABLE_COST);
    if (!best || cost < bestCost) {
      best = resting;
      bestCost = cost;
    }
  }
  const chosen = best ?? settle(floor, box, floorWidth / 2, 0);
  raise(floor, box, chosen);
  return chosen;
};

export type Pile = {
  readonly places: ReadonlyArray<Resting>;
  readonly height: number;
};

// Where each box of a pile comes to lie on a floor of the given width.
export const packPile = (
  boxes: ReadonlyArray<Box>,
  floorWidth: number,
  seed: number,
  style: PileStyle,
): Pile => {
  const floor = newFloor(floorWidth);
  const laying = { floor, floorWidth, random: seededRandom(seed), style };
  const places = boxes.map((box) => layDown(laying, box));
  return {
    places,
    height: floor.reduce((top, column) => Math.max(top, column), 0),
  };
};
