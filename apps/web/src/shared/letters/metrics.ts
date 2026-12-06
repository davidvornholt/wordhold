import type { Hold } from './hold';
import { HOLDS } from './hold';

// Measuring letters. Advance widths and kerning come from the page itself,
// ink bounds from a canvas. A letter leans about the point its foot rests
// on, so nothing floats above the rule or sinks into it: a flat foot turns
// about its corner, a round one rolls. All lengths are in em.

export type Glyph = {
  readonly advance: number;
  // The ink's edges, measured from the letter's origin on the baseline.
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
  // The middle of the ink, which a flying or lying letter turns about.
  readonly centerX: number;
  readonly centerY: number;
  // Where the foot rests when the letter tips to the left or to the right.
  readonly footLeft: number;
  readonly footRight: number;
  readonly footLift: number;
};

export const WORD_FONT_FAMILY = 'Bricolage Grotesque Variable';
export const WORD_FONT_WEIGHT = 620;
// The width of a space between two words on a shelf.
export const SPACE = 0.25;

const PROBE_SIZE = 200;
export const NARROW_QUERY = '(max-width: 639.98px)';
const FLAT_FOOT = 0.05;
// Set tight, r and n close into an m. In a spelling app that is a wrong
// letter, so the pair keeps this much more room.
const RN_GUARD = 0.016;
const NARROW_EXTRA_TRACKING = 0.008;
const LEANING_EXTRA_WIDTH = 1.04;

// How round a letter's foot is, as a share of its width.
const ROUND_FEET: ReadonlyArray<readonly [string, number]> = [
  ['oceOCGQöéè0', 0.5],
  ['vV', 0.48],
  ['y', 0.46],
  ['8', 0.45],
  ['sSU', 0.42],
  ['J3?', 0.4],
  ['uü', 0.38],
  ['g', 0.36],
  ['aädbqj', 0.3],
  ['t', 0.28],
  ['w', 0.24],
  ['p', 0.2],
];

const roundness = new Map<string, number>(
  ROUND_FEET.flatMap(([letters, share]) =>
    [...letters].map((letter) => [letter, share] as const),
  ),
);

type Tools = {
  readonly probe: HTMLSpanElement;
  readonly canvas: CanvasRenderingContext2D | null;
};

// A point of a letter's ink, from the middle of the ink: to the right and
// down, in em.
export type InkPoint = readonly [number, number];

let tools: Tools | undefined;
const glyphs = new Map<string, Glyph>();
const kernings = new Map<string, number>();
const outlines = new Map<string, ReadonlyArray<InkPoint>>();

// Standing letters are narrower on a phone, so every measure is kept per
// width of the typeface.
export const isNarrow = (): boolean =>
  globalThis.matchMedia(NARROW_QUERY).matches;

const widthClass = (): string => (isNarrow() ? 'narrow' : 'wide');

const measuringTools = (): Tools => {
  if (tools?.probe.isConnected) {
    return tools;
  }
  const probe = document.createElement('span');
  probe.className = 'word-probe';
  probe.setAttribute('aria-hidden', 'true');
  document.body.append(probe);
  const canvas = document.createElement('canvas').getContext('2d');
  if (canvas) {
    canvas.font = `${WORD_FONT_WEIGHT} ${PROBE_SIZE}px "${WORD_FONT_FAMILY}"`;
  }
  tools = { probe, canvas };
  return tools;
};

const advanceOf = (text: string): number => {
  const { probe } = measuringTools();
  probe.textContent = text;
  return probe.getBoundingClientRect().width / PROBE_SIZE;
};

const measureGlyph = (character: string): Glyph => {
  const advance = advanceOf(character);
  const ink = measuringTools().canvas?.measureText(character);
  // The canvas sets the letter at full width; the page may set it narrower.
  const squeeze = ink?.width ? advance / (ink.width / PROBE_SIZE) : 1;
  const left = ink ? (-ink.actualBoundingBoxLeft / PROBE_SIZE) * squeeze : 0;
  const right = ink
    ? (ink.actualBoundingBoxRight / PROBE_SIZE) * squeeze
    : advance;
  const top = ink ? ink.actualBoundingBoxAscent / PROBE_SIZE : 1;
  const bottom = ink ? ink.actualBoundingBoxDescent / PROBE_SIZE : 0;
  const round = (roundness.get(character) ?? FLAT_FOOT) * (right - left);
  return {
    advance,
    left,
    right,
    top,
    bottom,
    width: right - left,
    height: top + bottom,
    centerX: (left + right) / 2,
    centerY: (top - bottom) / 2,
    footLeft: left + round,
    footRight: right - round,
    footLift: round,
  };
};

export const glyphOf = (character: string): Glyph => {
  const key = `${widthClass()}${character}`;
  const known = glyphs.get(key);
  if (known) {
    return known;
  }
  const measured = measureGlyph(character);
  glyphs.set(key, measured);
  return measured;
};

const OUTLINE_DIRECTIONS = 24;
const OUTLINE_MARGIN = 2;
const INK_ALPHA = 128;

// The first and the last inked pixel of every row of a drawn letter.
const inkEdges = (
  pixels: ImageData,
  toPoint: (column: number, row: number) => InkPoint,
): Array<InkPoint> => {
  const edges: Array<InkPoint> = [];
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
      edges.push(
        toPoint(first, row),
        toPoint(last + 1, row),
        toPoint(first, row + 1),
        toPoint(last + 1, row + 1),
      );
    }
  }
  return edges;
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
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const font = `${WORD_FONT_WEIGHT} ${PROBE_SIZE}px "${WORD_FONT_FAMILY}"`;
  if (!context) {
    return box;
  }
  context.font = font;
  const ink = context.measureText(character);
  const drawnWidth = ink.actualBoundingBoxLeft + ink.actualBoundingBoxRight;
  if (!(drawnWidth > 0 && glyph.height > 0)) {
    return box;
  }
  canvas.width = Math.ceil(drawnWidth) + 2 * OUTLINE_MARGIN;
  canvas.height = Math.ceil(glyph.height * PROBE_SIZE) + 2 * OUTLINE_MARGIN;
  // Sizing a canvas clears its settings.
  context.font = font;
  context.fillText(
    character,
    OUTLINE_MARGIN + ink.actualBoundingBoxLeft,
    OUTLINE_MARGIN + ink.actualBoundingBoxAscent,
  );
  // The canvas sets the letter at full width; the page may set it narrower.
  const squeeze = glyph.width / (drawnWidth / PROBE_SIZE);
  // A browser that guards against fingerprinting may hand back other pixels
  // than it drew, so no point is taken to lie outside the ink's box.
  const edges = inkEdges(
    context.getImageData(0, 0, canvas.width, canvas.height),
    (column, row) => [
      Math.max(
        -halfWidth,
        Math.min(
          halfWidth,
          ((column - OUTLINE_MARGIN) / PROBE_SIZE) * squeeze - halfWidth,
        ),
      ),
      Math.max(
        -halfHeight,
        Math.min(halfHeight, (row - OUTLINE_MARGIN) / PROBE_SIZE - halfHeight),
      ),
    ],
  );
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

// What the typeface moves the second letter of a pair by.
export const kerningOf = (before: string, after: string): number => {
  if (before === '' || before === ' ' || after === ' ') {
    return 0;
  }
  const key = `${widthClass()}${before}${after}`;
  const known = kernings.get(key);
  if (known !== undefined) {
    return known;
  }
  const guard =
    before === 'r' && (after === 'n' || after === 'm') ? RN_GUARD : 0;
  const measured =
    advanceOf(before + after) -
    glyphOf(before).advance -
    glyphOf(after).advance +
    guard;
  kernings.set(key, measured);
  return measured;
};

// How wide a word stands, before any of it is built.
export const wordWidth = (text: string, hold: Hold): number => {
  const { lean, tracking } = HOLDS[hold];
  const step = tracking + (isNarrow() ? NARROW_EXTRA_TRACKING : 0);
  let width = 0;
  let before = '';
  for (const character of text) {
    if (character === ' ') {
      width += SPACE;
      before = '';
    } else {
      width +=
        glyphOf(character).advance +
        (before === '' && width === 0 ? 0 : step) +
        kerningOf(before, character);
      before = character;
    }
  }
  return lean > 0 ? width * LEANING_EXTRA_WIDTH : width;
};

const LOADED_FONT = `${WORD_FONT_WEIGHT} 100px "${WORD_FONT_FAMILY}"`;

// Whether the typeface can set this text now.
export const lettersLoaded = (text: string): boolean =>
  document.fonts.check(LOADED_FONT, text);

// Calls back once the typeface can set this text, so that what is measured
// is what is shown. A typeface that fails to load is not waited for: the
// letters are then measured and shown in the fallback alike.
export const whenLettersReady = (text: string, ready: () => void): void => {
  document.fonts.load(LOADED_FONT, text).then(ready, ready);
};
