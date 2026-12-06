import { scanWcag22AaViolations } from '@davidvornholt/a11y-testing/axe';
import { expect, test } from '@playwright/test';
import { assertNoAccessibilityViolations } from './a11y-assertions';

// How a practice card moves from typing to its verdict. The letters move
// here, so motion stays on.

// The frames it takes for a word's letters to come to rest, with room.
const SETTLED_FRAMES = 40;

const global = <Value>(name: string): Value =>
  Reflect.get(globalThis, name) as Value;

test('a quick answer leaves the key as it is until the verdict', async ({
  page,
}) => {
  await page.goto('/?state=practice-session');
  const answer = page.getByLabel('Deine Antwort');
  await answer.fill('memory');
  // Every look the key takes from here on.
  await page.locator('form').evaluate((form) => {
    const looks: Array<string> = [];
    const note = () => {
      const key = form.querySelector<HTMLButtonElement>(
        'button[type="submit"]',
      );
      const look = `${key?.textContent}${key?.disabled ? ', disabled' : ''}`;
      if (looks.at(-1) !== look) {
        looks.push(look);
      }
    };
    note();
    new MutationObserver(note).observe(form, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    Object.defineProperty(globalThis, '__keyLooks', { get: () => looks });
  });

  await answer.press('Enter');
  await expect(page.getByText('Richtig')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Weiter' })).toBeFocused();
  expect(
    await page.evaluate(() => Reflect.get(globalThis, '__keyLooks')),
  ).toEqual(['Prüfen', 'Weiter']);
});

test('an answer that takes long to check says so', async ({ page }) => {
  await page.goto('/?state=practice-deferred');
  const answer = page.getByLabel('Deine Antwort');
  await answer.fill('first answer');
  await answer.press('Enter');

  await expect(answer).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Wird geprüft …' }),
  ).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Weiß ich nicht' }),
  ).toBeDisabled();
  assertNoAccessibilityViolations(await scanWcag22AaViolations(page));

  await page.getByRole('button', { name: 'Resolve submission' }).click();
  await expect(page.getByText('Noch nicht sicher')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Wird geprüft …' }),
  ).toHaveCount(0);
});

test('the letters that were right stay where they were typed', async ({
  page,
}) => {
  await page.goto('/?state=practice-session');
  const answer = page.getByLabel('Deine Antwort');
  await answer.fill('memroy');
  // Where the letters of the right word are, frame by frame, once it stands.
  await page.evaluate(() => {
    const lefts: Array<number> = [];
    let frames = 0;
    const watch = () => {
      const letters = document.querySelectorAll<HTMLElement>(
        '[data-answer-word] .letter:not(.letter-hollow)',
      );
      frames += letters.length > 0 ? 1 : 0;
      for (const letter of letters) {
        if (letter.style.visibility !== 'hidden') {
          lefts.push(letter.getBoundingClientRect().left);
        }
      }
      requestAnimationFrame(watch);
    };
    watch();
    Object.defineProperty(globalThis, '__letterLefts', { get: () => lefts });
    Object.defineProperty(globalThis, '__letterFrames', { get: () => frames });
  });
  const line = await page.locator('.word-line').boundingBox();

  await answer.press('Enter');
  await expect(page.getByText('Noch nicht sicher')).toBeVisible();
  await expect
    .poll(() => page.evaluate(global<number>, '__letterFrames'))
    .toBeGreaterThan(SETTLED_FRAMES);
  const lefts = await page.evaluate(global<Array<number>>, '__letterLefts');
  // A letter that leans reaches a little past the edge of the line.
  expect(Math.min(...lefts)).toBeGreaterThan((line?.x ?? 0) - 8);
});

type AnswerFrame = {
  readonly lefts: ReadonlyArray<number>;
  readonly tops: ReadonlyArray<number>;
  readonly gapOpen: boolean;
};

test('a right answer stands on as it was typed', async ({ page }) => {
  await page.goto('/?state=practice-session');
  const answer = page.getByLabel('Deine Antwort');
  await answer.fill('memory');
  // Where the line draws each typed letter.
  const typed = await page.locator('.typed-text').evaluate((drawn) => {
    const text = drawn.firstChild;
    return [...(drawn.textContent ?? '')].map((_, index) => {
      const letter = document.createRange();
      if (text) {
        letter.setStart(text, index);
        letter.setEnd(text, index + 1);
      }
      const box = letter.getBoundingClientRect();
      return { left: box.left, top: box.top };
    });
  });
  // Where the letters of the judged answer are, and whether the gap for the
  // tail of the y is open, frame by frame.
  await page.evaluate(() => {
    const frames: Array<AnswerFrame> = [];
    const watch = () => {
      const letters = [
        ...document.querySelectorAll<HTMLElement>('[data-answer-word] .letter'),
      ].map((letter) => letter.getBoundingClientRect());
      const gap = document.querySelector<HTMLElement>(
        '[data-answer-word] .tail-gap',
      );
      if (letters.length > 0 && gap) {
        frames.push({
          lefts: letters.map((letter) => letter.left),
          tops: letters.map((letter) => letter.top),
          gapOpen:
            gap.style.visibility !== 'hidden' &&
            Number.parseFloat(getComputedStyle(gap, '::before').blockSize) > 0,
        });
      }
      requestAnimationFrame(watch);
    };
    watch();
    Object.defineProperty(globalThis, '__answerFrames', { get: () => frames });
  });

  await answer.press('Enter');
  await expect(page.getByText('Richtig')).toBeVisible();
  await expect
    .poll(
      async () =>
        (await page.evaluate(global<Array<AnswerFrame>>, '__answerFrames'))
          .length,
    )
    .toBeGreaterThan(SETTLED_FRAMES);
  const frames = await page.evaluate(
    global<Array<AnswerFrame>>,
    '__answerFrames',
  );
  const [first] = frames;
  for (const frame of frames) {
    // No letter moves, sideways or up, from its first frame to its last.
    expect(frame.lefts).toEqual(first?.lefts);
    expect(frame.tops).toEqual(first?.tops);
    expect(frame.gapOpen).toBe(true);
  }
  // And each stands where it was typed.
  for (const [index, letter] of typed.entries()) {
    expect(Math.abs((first?.lefts[index] ?? 0) - letter.left)).toBeLessThan(
      0.75,
    );
  }
});
