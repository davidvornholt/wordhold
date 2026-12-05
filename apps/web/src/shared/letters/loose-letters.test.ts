import { expect, it } from 'bun:test';
import { looseLetters } from './loose-letters';

it('a heap gets as many letters as asked for, the same ones every time', () => {
  const letters = looseLetters('fr', 20, 7);
  expect(letters).toHaveLength(20);
  expect(looseLetters('fr', 20, 7)).toEqual(letters);
  expect(looseLetters('fr', 20, 8)).not.toEqual(letters);
});

it('no letter repeats before the alphabet is used up', () => {
  const letters = looseLetters('en', 22, 3);
  expect(new Set(letters).size).toBe(22);
  expect(looseLetters('en', 40, 3)).toHaveLength(40);
});

it('a language without an alphabet of its own still gets letters', () => {
  expect(looseLetters('xx', 5, 1)).toHaveLength(5);
});
