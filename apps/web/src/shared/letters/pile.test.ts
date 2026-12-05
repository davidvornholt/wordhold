import { describe, expect, it } from 'bun:test';
import type { Box } from './pile';
import { packPile } from './pile';

const boxes: ReadonlyArray<Box> = [...'voisngarebqulhptcmdj'].map(
  (character, index) => ({
    character,
    width: 20 + (index % 4) * 4,
    height: 26 + (index % 3) * 10,
  }),
);

describe('packing a pile of loose letters', () => {
  it('lays the same pile for the same seed', () => {
    expect(packPile(boxes, 220, 111, { heaped: true })).toEqual(
      packPile(boxes, 220, 111, { heaped: true }),
    );
  });

  it('keeps every letter on the floor it was given', () => {
    const pile = packPile(boxes, 220, 111, { heaped: true });
    expect(pile.places).toHaveLength(boxes.length);
    for (const place of pile.places) {
      expect(place.x).toBeGreaterThan(0);
      expect(place.x).toBeLessThan(220);
      expect(place.middle).toBeGreaterThan(0);
    }
  });

  it('heaps higher on a narrower floor', () => {
    const wide = packPile(boxes, 600, 111, {});
    const narrow = packPile(boxes, 160, 111, {});
    expect(narrow.height).toBeGreaterThan(wide.height);
  });
});
