// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';

// Watching an answer on its line frame by frame, for the tests that check
// that it keeps its place from the last key typed until its card has moved
// on: when it is judged, and when the copy of it sinks behind the rule.

// How far a letter may be drawn from where it was typed, in pixels. The
// answer is drawn by the same means before and after, so this is room for
// rounding only.
export const SAME_PLACE = 0.01;
// A copy that sinks is laid out apart from the line, and a browser lays
// everything out in steps of a 64th of a pixel, so a copy may be one step
// off.
const COPY_PLACE = 0.02;
// The frames it takes for an answer to come to rest after its verdict, with
// room.
export const SETTLED_FRAMES = 40;

export const pageGlobal = <Value>(name: string): Value =>
  Reflect.get(globalThis, name) as Value;

export type Letter = { readonly left: number; readonly top: number };

export type Frame = {
  // Where the line draws each character of the answer, or nothing when no
  // text stands on the line.
  readonly letters?: Array<Letter>;
  // Whether the rule gives way somewhere under the answer.
  readonly gaps: boolean;
};

type Sunk = {
  // Where each copy that sinks draws the characters, the moment the copies
  // are put on the page: one copy is seen above the rule, one under it.
  readonly copies: ReadonlyArray<ReadonlyArray<Letter>>;
  // The bottom edge of what is seen of the copy above the rule.
  readonly edge: number;
};

// Notes, in the page, what stands on the answer line in every frame
// (__answerFrames, and __answerNow for this moment), and the copies that
// sink each time a card moves on (__sunk).
export const watchAnswer = (): void => {
  const lettersIn = (root: ParentNode): Array<Letter> | undefined => {
    const text = root.querySelector('.typed-text')?.firstChild;
    if (!text) {
      return;
    }
    return [...(text.textContent ?? '')].map((_, index) => {
      const letter = document.createRange();
      letter.setStart(text, index);
      letter.setEnd(text, index + 1);
      const box = letter.getBoundingClientRect();
      return { left: box.left, top: box.top };
    });
  };
  const now = (): Frame => {
    const stands = document.querySelector('main [data-answer-word]');
    const cover = stands?.querySelector<HTMLElement>('.typed-gaps');
    return {
      letters: stands ? lettersIn(stands) : undefined,
      gaps: cover ? cover.style.backgroundImage !== 'none' : false,
    };
  };
  const frames: Array<Frame> = [];
  const watch = () => {
    frames.push(now());
    requestAnimationFrame(watch);
  };
  watch();
  const sunk: Array<Sunk> = [];
  let sinking = false;
  new MutationObserver(() => {
    const copies = [
      ...document.querySelectorAll<HTMLElement>('body > div[aria-hidden]'),
    ].filter((copy) => copy.querySelector('.typed-text'));
    if (copies.length > 0 && !sinking) {
      sunk.push({
        copies: copies.map((copy) => lettersIn(copy) ?? []),
        edge: copies[0]?.getBoundingClientRect().bottom ?? 0,
      });
    }
    sinking = copies.length > 0;
  }).observe(document.body, { childList: true });
  Object.defineProperty(globalThis, '__answerFrames', { get: () => frames });
  Object.defineProperty(globalThis, '__answerNow', { get: now });
  Object.defineProperty(globalThis, '__sunk', { get: () => sunk });
};

export const expectSamePlace = (
  letters: ReadonlyArray<Letter> | undefined,
  typed: ReadonlyArray<Letter>,
  within = SAME_PLACE,
): void => {
  expect(letters).toHaveLength(typed.length);
  for (const [index, letter] of (letters ?? []).entries()) {
    expect(Math.abs(letter.left - (typed[index]?.left ?? 0))).toBeLessThan(
      within,
    );
    expect(Math.abs(letter.top - (typed[index]?.top ?? 0))).toBeLessThan(
      within,
    );
  }
};

// Where the line draws the answer now.
export const drawnNow = async (page: Page): Promise<ReadonlyArray<Letter>> =>
  (await page.evaluate(pageGlobal<Frame>, '__answerNow')).letters ?? [];

export const frameCount = async (page: Page): Promise<number> =>
  (await page.evaluate(pageGlobal<Array<Frame>>, '__answerFrames')).length;

export const sinkCount = async (page: Page): Promise<number> =>
  (await page.evaluate(pageGlobal<Array<Sunk>>, '__sunk')).length;

export const ruleTop = (page: Page): Promise<number> =>
  page
    .locator('main .word-line-rule')
    .first()
    .evaluate((rule) => rule.getBoundingClientRect().top);

// The copies that sink as the card moves on, the `number`th to sink on this
// page, start where the answer stood, are cut off at the top of the rule,
// and are gone once they have sunk.
export const expectSinksFrom = async (
  page: Page,
  number: number,
  typed: ReadonlyArray<Letter>,
  rule: number,
) => {
  await expect.poll(() => sinkCount(page)).toBe(number);
  const sunk = (await page.evaluate(pageGlobal<Array<Sunk>>, '__sunk')).at(
    number - 1,
  );
  expect(sunk?.copies).toHaveLength(2);
  for (const copy of sunk?.copies ?? []) {
    expectSamePlace(copy, typed, COPY_PLACE);
  }
  expect(Math.abs((sunk?.edge ?? 0) - rule)).toBeLessThan(COPY_PLACE);
  await expect(page.locator('body > div[aria-hidden]')).toHaveCount(0);
};

// The next card is on screen once its prompt has replaced the last one.
export const expectNextCard = async (page: Page, last: string) => {
  await expect(page.getByRole('heading', { level: 2 })).not.toHaveText(last);
  await expect(page.getByLabel('Deine Antwort')).toBeFocused();
};
