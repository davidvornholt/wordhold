// Loose letters in a row: a word that fell over where it stood, so it can
// still be read. Each letter is the outline of its ink, tipped as far as it
// is told. It rests on the floor on its lowest point and lies against the
// letters before it. Lengths are in the unit of the outlines, angles in
// radians and clockwise.

// A point of a letter, from its middle: to the right and down.
export type Point = readonly [number, number];

// The points of a letter that lie farthest out, in turn around it.
export type Outline = ReadonlyArray<Point>;

export type Lying = {
  // The middle of the letter, from the row's left edge and above the floor.
  readonly x: number;
  readonly middle: number;
  readonly angle: number;
};

export type Row = {
  readonly places: ReadonlyArray<Lying>;
  readonly width: number;
  readonly height: number;
};

export const turned = (outline: Outline, angle: number): Outline => {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return outline.map(([x, y]) => [
    x * cosine - y * sine,
    x * sine + y * cosine,
  ]);
};

// How far a turned letter reaches below its middle.
export const reachBelow = (outline: Outline, angle: number): number => {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  let lowest = Number.NEGATIVE_INFINITY;
  for (const [x, y] of outline) {
    lowest = Math.max(lowest, x * sine + y * cosine);
  }
  return lowest;
};

type Span = readonly [number, number];

// From where to where an outline reaches along a direction.
const spanAlong = (outline: Outline, across: number, down: number): Span => {
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (const [x, y] of outline) {
    const along = x * across + y * down;
    low = Math.min(low, along);
    high = Math.max(high, along);
  }
  return [low, high];
};

// Whether one of the first outline's sides has the second beyond it by at
// least this much air. Two letters keep clear of each other when that holds
// for either of them.
const hasSideClearOf = (one: Outline, other: Outline, air: number): boolean => {
  for (const [index, from] of one.entries()) {
    const to = one[(index + 1) % one.length] ?? from;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (length > 0) {
      const across = (to[1] - from[1]) / length;
      const down = (from[0] - to[0]) / length;
      const [oneLow, oneHigh] = spanAlong(one, across, down);
      const [otherLow, otherHigh] = spanAlong(other, across, down);
      if (oneLow - otherHigh >= air || otherLow - oneHigh >= air) {
        return true;
      }
    }
  }
  return false;
};

type Lain = {
  // The outline where the letter lies: from the row's left edge and down
  // from the floor, which is below zero.
  readonly outline: Outline;
  readonly right: number;
};

const STEPS_PER_LETTER = 80;

// Where each letter comes to lie when the letters fall over in the order
// given. `angles` says how far each has tipped, `air` how much room stays
// between two of them.
export const layRow = (
  outlines: ReadonlyArray<Outline>,
  angles: ReadonlyArray<number>,
  air: number,
): Row => {
  const places: Array<Lying> = [];
  const lain: Array<Lain> = [];
  let width = 0;
  let height = 0;
  for (const [index, outline] of outlines.entries()) {
    const angle = angles[index] ?? 0;
    const shape = turned(outline, angle);
    const [left, right] = spanAlong(shape, 1, 0);
    const [top, bottom] = spanAlong(shape, 0, 1);
    const lyingAt = (middle: number): Outline =>
      shape.map(([across, down]) => [middle + across, down - bottom]);
    const isClearAt = (middle: number): boolean => {
      const placed = lyingAt(middle);
      return lain.every(
        (before) =>
          before.right + air <= middle + left ||
          hasSideClearOf(before.outline, placed, air) ||
          hasSideClearOf(placed, before.outline, air),
      );
    };
    // Set down clear of everything, then moved toward the letters before it
    // until it lies against one. It never passes the middle of the last.
    const last = places.at(-1);
    let x = last ? width + air - left : -left;
    if (last) {
      const step = (right - left) / STEPS_PER_LETTER;
      while (x - step > last.x && isClearAt(x - step)) {
        x -= step;
      }
    }
    places.push({ x, middle: bottom, angle });
    lain.push({ outline: lyingAt(x), right: x + right });
    width = Math.max(width, x + right);
    height = Math.max(height, bottom - top);
  }
  return { places, width, height };
};

const FIRST_TIP = (7 * Math.PI) / 180;
const FLAT = Math.PI / 2;
// Above one, so the letters at the start tip less than an even share and
// the start of the word is the easiest to read.
const TIP_CURVE = 1.3;

// How far each letter of a word has tipped that fell over toward its end:
// the first barely, each one further than the one before, and the last lies
// flat.
export const toppled = (count: number): ReadonlyArray<number> =>
  Array.from({ length: count }, (_, index) =>
    count === 1
      ? FLAT
      : FIRST_TIP + (FLAT - FIRST_TIP) * (index / (count - 1)) ** TIP_CURVE,
  );
