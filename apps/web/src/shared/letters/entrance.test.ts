import { describe, expect, it } from 'bun:test';
import { dropDownWindow, dropInTurn } from './entrance';

const WINDOW = 800;
const ROW = 50;
// The latest a word of a list starts to drop, in seconds.
const LATEST = 0.46;

const at = (top: number) => dropDownWindow({ top, bottom: top + ROW }, WINDOW);

describe('dropDownWindow', () => {
  it('drops the words in the window from its top to its bottom', () => {
    const delays = [0, 200, 400, 750].map((top) => at(top)?.delay ?? -1);
    for (const [index, delay] of delays.entries()) {
      expect(delay).toBeGreaterThan(delays[index - 1] ?? -1);
    }
    expect(delays[0]).toBe(dropInTurn(0).delay);
    expect(delays.at(-1)).toBeLessThanOrEqual(LATEST);
  });

  it('starts a word that reaches into the window from above with the first', () => {
    expect(at(-ROW / 2)?.delay).toBe(dropInTurn(0).delay);
  });

  it('lets a word outside the window stand at once', () => {
    expect(at(WINDOW)).toBeUndefined();
    expect(at(3 * WINDOW)).toBeUndefined();
    expect(at(-ROW)).toBeUndefined();
  });
});
