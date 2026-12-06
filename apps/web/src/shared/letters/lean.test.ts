import { describe, expect, it } from 'bun:test';
import { chooseLeans } from './lean';

const shaky = { strong: true, compact: false };

describe('which letters of a word tip', () => {
  it('chooses the same letters for the same word', () => {
    const letters = [...'accommodation'];
    expect([...chooseLeans(letters, 42, shaky)]).toEqual([
      ...chooseLeans(letters, 42, shaky),
    ]);
  });

  it('tips at least one letter and never two neighbors', () => {
    for (const word of ['memory', 'accommodation', 'voisin', 'ab', 'x']) {
      const tipped = [
        ...chooseLeans([...word], word.length * 31, shaky).keys(),
      ];
      expect(tipped.length).toBeGreaterThanOrEqual(1);
      for (const index of tipped) {
        expect(tipped).not.toContain(index + 1);
      }
    }
  });

  it('leaves the first letter standing when another can lean', () => {
    for (let seed = 0; seed < 40; seed += 1) {
      expect(chooseLeans([...'memory'], seed, shaky).has(0)).toBe(false);
    }
  });

  it('tips only two-footed letters to the right', () => {
    for (let seed = 0; seed < 40; seed += 1) {
      const letters = [...'luggage booked'];
      const tippedRight = [...chooseLeans(letters, seed, shaky)]
        .filter(([, lean]) => lean > 0)
        .map(([index]) => letters[index] ?? '');
      for (const letter of tippedRight) {
        expect('mnhkHMNKARX').toContain(letter);
      }
    }
  });

  it('tips more letters of a shaky word than of a settling one', () => {
    const letters = [...'accommodation'];
    const settling = chooseLeans(letters, 5, { strong: false, compact: false });
    expect(chooseLeans(letters, 5, shaky).size).toBeGreaterThanOrEqual(
      settling.size,
    );
  });
});
