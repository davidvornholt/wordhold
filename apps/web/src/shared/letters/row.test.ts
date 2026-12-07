import { describe, expect, it } from 'bun:test';
import type { Outline } from './row';
import { layRow, reachBelow, toppled, turned } from './row';

const RADIANS = Math.PI / 180;
const CLOSE = 6;

// A letter as wide and as high as given, with its corners as its outline.
const block = (width: number, height: number): Outline => [
  [-width / 2, -height / 2],
  [width / 2, -height / 2],
  [width / 2, height / 2],
  [-width / 2, height / 2],
];

const letters = [
  block(30, 40),
  block(24, 60),
  block(34, 40),
  block(12, 60),
  block(30, 40),
];
const tipped = [8, 20, 40, 65, 90].map((degrees) => degrees * RADIANS);
const air = 2;

describe('laying a row of fallen letters', () => {
  it('rests every letter on the floor on its lowest point', () => {
    const row = layRow(letters, tipped, air);
    expect(row.places).toHaveLength(letters.length);
    for (const [index, place] of row.places.entries()) {
      const outline = letters[index] ?? [];
      expect(place.middle).toBeCloseTo(reachBelow(outline, place.angle), CLOSE);
      const lowest = Math.max(
        ...turned(outline, place.angle).map(([, down]) => down),
      );
      expect(place.middle - lowest).toBeCloseTo(0, CLOSE);
    }
  });

  it('keeps the letters in the order they were given', () => {
    const middles = layRow(letters, tipped, air).places.map((place) => place.x);
    expect(middles).toEqual(
      [...new Set(middles)].sort((one, two) => one - two),
    );
  });

  it('lays a tipped letter closer than its box would allow', () => {
    // Two letters tipped the same way lie against each other like fallen
    // dominoes, so together they take less room than their two widths.
    const pair = [block(12, 60), block(12, 60)];
    const angles = [60 * RADIANS, 60 * RADIANS];
    const [one, two] = layRow(pair, angles, air).places;
    const widthOfOne = layRow([block(12, 60)], [60 * RADIANS], air).width;
    expect((two?.x ?? 0) - (one?.x ?? 0)).toBeLessThan(widthOfOne);
  });

  it('never lays one letter into another', () => {
    const row = layRow(letters, tipped, air);
    const lying = row.places.map((place, index) =>
      turned(letters[index] ?? [], place.angle).map(
        ([across, down]): readonly [number, number] => [
          place.x + across,
          down - place.middle,
        ],
      ),
    );
    // The corners of a letter that lie inside the letter before it. The
    // letters are blocks, so a corner inside one lies on the inner side of
    // all four of its sides.
    const sunk = lying.flatMap((outline, index) => {
      const before = lying[index - 1] ?? [];
      return outline.filter(
        ([x, y]) =>
          before.length > 0 &&
          before.every(([fromX, fromY], side) => {
            const [toX, toY] = before[(side + 1) % before.length] ?? [0, 0];
            return (
              (toX - fromX) * (y - fromY) - (toY - fromY) * (x - fromX) > 0
            );
          }),
      );
    });
    expect(sunk).toEqual([]);
  });

  it('is as wide as its letters reach and as high as the tallest lies', () => {
    const row = layRow(letters, tipped, air);
    const reach = Math.max(
      ...row.places.flatMap((place, index) =>
        turned(letters[index] ?? [], place.angle).map(
          ([across]) => place.x + across,
        ),
      ),
    );
    expect(row.width).toBeCloseTo(reach, CLOSE);
    expect(row.height).toBeGreaterThan(40);
    expect(row.height).toBeLessThan(72);
  });
});

describe('a word that fell over', () => {
  it('tips each letter further than the one before, until the last lies flat', () => {
    const tips = toppled(9).map((angle) => angle / RADIANS);
    expect(tips).toEqual([...new Set(tips)].sort((one, two) => one - two));
    expect(tips.at(0)).toBeCloseTo(7, CLOSE);
    expect(tips.at(-1)).toBeCloseTo(90, CLOSE);
  });

  it('lays a single letter flat', () => {
    expect(toppled(1)).toEqual([Math.PI / 2]);
  });
});
