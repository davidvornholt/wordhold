import {
  glyphOf,
  PROBE_SIZE,
  WORD_FONT_FAMILY,
  WORD_FONT_WEIGHT,
  widthClass,
} from './metrics';

// Where the ink of a letter lies: its outline, which a loose letter rests
// on, and its tail below the baseline, which a rule gives way to. The letter
// is drawn on a canvas and its pixels are read. All lengths are in em.

// A point of a letter's ink, from the middle of the ink: to the right and
// down, in em.
export type InkPoint = readonly [number, number];

const outlines = new Map<string, ReadonlyArray<InkPoint>>();
const tails = new Map<string, Tail | undefined>();

const OUTLINE_DIRECTIONS = 24;
const OUTLINE_MARGIN = 2;
const INK_ALPHA = 128;

type InkRow = {
  readonly row: number;
  // The first inked pixel of the row and the one after its last.
  readonly first: number;
  readonly end: number;
};

// A letter drawn on a canvas, to see where its ink lies.
type Drawn = {
  readonly rows: ReadonlyArray<InkRow>;
  // The column the letter's origin is drawn at and the row of its baseline.
  readonly origin: number;
  readonly baseline: number;
  // The canvas sets the letter at full width; the page may set it narrower.
  readonly squeeze: number;
};

const inkRows = (pixels: ImageData): Array<InkRow> => {
  const rows: Array<InkRow> = [];
  for (let row = 0; row < pixels.height; row += 1) {
    let first = -1;
    let last = -1;
    for (let column = 0; column < pixels.width; column += 1) {
      const alpha = pixels.data[(row * pixels.width + column) * 4 + 3] ?? 0;
      if (alpha >= INK_ALPHA) {
        first = first < 0 ? column : first;
        last = column;
      }
    }
    if (first >= 0) {
      rows.push({ row, first, end: last + 1 });
    }
  }
  return rows;
};

const drawLetter = (character: string): Drawn | undefined => {
  const glyph = glyphOf(character);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const font = `${WORD_FONT_WEIGHT} ${PROBE_SIZE}px "${WORD_FONT_FAMILY}"`;
  if (!context) {
    return;
  }
  context.font = font;
  const ink = context.measureText(character);
  const drawnWidth = ink.actualBoundingBoxLeft + ink.actualBoundingBoxRight;
  if (!(drawnWidth > 0 && glyph.height > 0)) {
    return;
  }
  canvas.width = Math.ceil(drawnWidth) + 2 * OUTLINE_MARGIN;
  canvas.height = Math.ceil(glyph.height * PROBE_SIZE) + 2 * OUTLINE_MARGIN;
  // Sizing a canvas clears its settings.
  context.font = font;
  const origin = OUTLINE_MARGIN + ink.actualBoundingBoxLeft;
  const baseline = OUTLINE_MARGIN + ink.actualBoundingBoxAscent;
  context.fillText(character, origin, baseline);
  return {
    rows: inkRows(context.getImageData(0, 0, canvas.width, canvas.height)),
    origin,
    baseline,
    squeeze: glyph.width / (drawnWidth / PROBE_SIZE),
  };
};

const measureOutline = (character: string): ReadonlyArray<InkPoint> => {
  const glyph = glyphOf(character);
  const halfWidth = glyph.width / 2;
  const halfHeight = glyph.height / 2;
  const box: ReadonlyArray<InkPoint> = [
    [-halfWidth, -halfHeight],
    [halfWidth, -halfHeight],
    [halfWidth, halfHeight],
    [-halfWidth, halfHeight],
  ];
  const drawn = drawLetter(character);
  if (!drawn) {
    return box;
  }
  // A browser that guards against fingerprinting may hand back other pixels
  // than it drew, so no point is taken to lie outside the ink's box.
  const toPoint = (column: number, row: number): InkPoint => [
    Math.max(
      -halfWidth,
      Math.min(
        halfWidth,
        ((column - OUTLINE_MARGIN) / PROBE_SIZE) * drawn.squeeze - halfWidth,
      ),
    ),
    Math.max(
      -halfHeight,
      Math.min(halfHeight, (row - OUTLINE_MARGIN) / PROBE_SIZE - halfHeight),
    ),
  ];
  const edges = drawn.rows.flatMap(({ row, first, end }) => [
    toPoint(first, row),
    toPoint(end, row),
    toPoint(first, row + 1),
    toPoint(end, row + 1),
  ]);
  const outline: Array<InkPoint> = [];
  for (let turn = 0; turn < OUTLINE_DIRECTIONS; turn += 1) {
    const angle = (turn / OUTLINE_DIRECTIONS) * 2 * Math.PI;
    const across = Math.cos(angle);
    const down = Math.sin(angle);
    let farthest: InkPoint | undefined;
    let reach = Number.NEGATIVE_INFINITY;
    for (const point of edges) {
      const along = point[0] * across + point[1] * down;
      if (along > reach) {
        reach = along;
        farthest = point;
      }
    }
    if (farthest && farthest !== outline.at(-1) && farthest !== outline[0]) {
      outline.push(farthest);
    }
  }
  return outline.length >= 3 ? outline : box;
};

// The outline of a letter's ink with its hollows filled in: the points of
// the ink that lie farthest out, in turn around the letter. It is what a
// loose letter rests on and lies against.
export const outlineOf = (character: string): ReadonlyArray<InkPoint> => {
  const key = `${widthClass()}${character}`;
  const known = outlines.get(key);
  if (known) {
    return known;
  }
  const measured = measureOutline(character);
  outlines.set(key, measured);
  return measured;
};

// The part of a letter that hangs below the baseline: g, p and y have one,
// a comma is one. The rule a word stands on gives way around it.
export type Tail = {
  // Between where the ink of the tail lies, from the letter's origin.
  readonly left: number;
  readonly right: number;
  // How far before the end of the letter's box the tail ends.
  readonly after: number;
  // How far under the baseline the tail hangs.
  readonly depth: number;
  // Nothing of the letter stands before its tail, or after it: a g is all
  // tail below the baseline, a p has its bowl after its tail and a q before
  // it. Beside such a tail the rule would go on only as a stub, to the end
  // of a shelf or to a tail of the next letter that is as near.
  readonly opens: boolean;
  readonly closes: boolean;
};

// A letter whose ink reaches further under the baseline than this has a
// tail. The foot of a percent sign does not reach that far.
const TAIL_DEPTH = 0.05;
// A round letter dips this far under the baseline at most. What of a letter
// with a tail lies lower is its tail.
const ROUND_DIP = 0.02;
// A tail that begins or ends this near the edge of its letter's box has
// nothing of the letter beside it there.
const STUB = 0.18;

const measureTail = (character: string): Tail | undefined => {
  const glyph = glyphOf(character);
  if (glyph.bottom <= TAIL_DEPTH) {
    return;
  }
  const drawn = drawLetter(character);
  let left = glyph.right;
  let right = glyph.left;
  for (const { row, first, end } of drawn?.rows ?? []) {
    if (drawn && row >= drawn.baseline + ROUND_DIP * PROBE_SIZE) {
      left = Math.min(
        left,
        ((first - drawn.origin) / PROBE_SIZE) * drawn.squeeze,
      );
      right = Math.max(
        right,
        ((end - drawn.origin) / PROBE_SIZE) * drawn.squeeze,
      );
    }
  }
  // Where the letter cannot be drawn and read, all of it counts as its tail.
  const read = left < right;
  const tailLeft = read ? Math.max(glyph.left, left) : glyph.left;
  const tailRight = read ? Math.min(glyph.right, right) : glyph.right;
  const after = glyph.advance - tailRight;
  return {
    left: tailLeft,
    right: tailRight,
    after,
    depth: glyph.bottom,
    opens: tailLeft <= STUB,
    closes: after <= STUB,
  };
};

// The tail of a letter, if it has one.
export const tailOf = (character: string): Tail | undefined => {
  const key = `${widthClass()}${character}`;
  if (!tails.has(key)) {
    tails.set(key, measureTail(character));
  }
  return tails.get(key);
};
