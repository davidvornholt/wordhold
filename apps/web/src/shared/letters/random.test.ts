import { describe, expect, it } from 'bun:test';
import { hashSeed, seededRandom, shuffled } from './random';

describe('seeded randomness', () => {
  it('hashes a text to the same seed every time', () => {
    expect(hashSeed('memory')).toBe(hashSeed('memory'));
    expect(hashSeed('memory')).not.toBe(hashSeed('memroy'));
  });

  it('repeats its sequence for a seed', () => {
    const first = seededRandom(111);
    const second = seededRandom(111);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it('stays between zero and one', () => {
    const random = seededRandom(7);
    for (let draw = 0; draw < 200; draw += 1) {
      const value = random();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('shuffles without losing a letter', () => {
    const inOrder = (letters: Array<string>) =>
      letters.toSorted((first, second) => first.localeCompare(second));
    expect(inOrder(shuffled('voisin', 3))).toEqual(inOrder([...'voisin']));
    expect(shuffled('voisin', 3)).toEqual(shuffled('voisin', 3));
  });
});
