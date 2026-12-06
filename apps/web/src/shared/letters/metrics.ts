import type { Hold } from './hold';
import { HOLDS } from './hold';

// Measuring letters. Advance widths and kerning come from the page itself,
// ink bounds from a canvas; where the ink lies within them is in ink.ts. A
// letter leans about the point its foot rests on, so nothing floats above
// the rule or sinks into it: a flat foot turns about its corner, a round one
// rolls. All lengths are in em.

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

// The size, in pixels, that letters are measured at.
export const PROBE_SIZE = 200;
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

let tools: Tools | undefined;
const glyphs = new Map<string, Glyph>();
const kernings = new Map<string, number>();

// Standing letters are narrower on a phone, so every measure is kept per
// width of the typeface.
export const isNarrow = (): boolean =>
  globalThis.matchMedia(NARROW_QUERY).matches;

export const widthClass = (): string => (isNarrow() ? 'narrow' : 'wide');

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
