import { describe, expect, it } from 'bun:test';
import { fittedKey, fittedWords } from './fitted-words';

describe('the words a line is fitted to', () => {
  it('come back as they were given, whatever characters they hold', () => {
    const words = [
      { hold: 'firm', text: 'Bio\nChemie' },
      { hold: 'shaky', text: 'erste\nzweite: dritte' },
      { hold: 'typed', text: '' },
    ] as const;
    expect(fittedWords(fittedKey(false, words))).toEqual([...words]);
  });

  it('changes its string with the width of the letters', () => {
    const words = [{ hold: 'firm', text: 'memory' }] as const;
    expect(fittedKey(true, words)).not.toBe(fittedKey(false, words));
  });
});
