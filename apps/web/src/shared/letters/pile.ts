// Loose letters that come to rest in a pile. Each letter is the box of its
// ink. It tips until it is carried on both sides of its middle, so every
// letter rests on the floor or on other letters and none covers another.
// The floor is a row of columns, each as high as what already lies in it.
// Lengths are in pixels, angles in radians.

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

const COLUMN = 2;
const FAR = 1e9;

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
