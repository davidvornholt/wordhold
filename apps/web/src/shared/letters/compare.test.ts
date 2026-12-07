import { describe, expect, it } from 'bun:test';
import { compareAnswer } from './compare';

describe('comparing a typed answer with the right word', () => {
  it('keeps every letter of a right answer', () => {
    const result = compareAnswer('journey', 'journey');
    expect(result.dropped).toEqual([]);
    expect(result.kept).toHaveLength(7);
  });

  it('drops a small letter where the word has a capital', () => {
    // Grading keeps case, so "haus" is wrong, and the letters have to show
    // which of them was.
    expect(compareAnswer('haus', 'Haus')).toEqual({
      kept: [
        [1, 1],
        [2, 2],
        [3, 3],
      ],
      dropped: [0],
    });
  });

  it('drops both letters of a swapped pair', () => {
    expect(compareAnswer('memroy', 'memory').dropped).toEqual([3, 4]);
  });

  it('drops a letter too many and keeps the rest in place', () => {
    const result = compareAnswer('lugggage', 'luggage');
    expect(result.dropped).toHaveLength(1);
    expect(result.kept).toHaveLength(7);
  });

  it('marks a missing letter by leaving its place unpaired', () => {
    const result = compareAnswer('acomodation', 'accommodation');
    expect(result.dropped).toEqual([]);
    const filled = new Set(result.kept.map(([, place]) => place));
    expect(13 - filled.size).toBe(2);
  });

  it('drops everything when less than half of the word is there', () => {
    expect(compareAnswer('xyz', 'journey')).toEqual({
      kept: [],
      dropped: [0, 1, 2],
    });
  });

  it('drops nothing of an empty answer', () => {
    expect(compareAnswer('', 'journey')).toEqual({ kept: [], dropped: [] });
  });
});
