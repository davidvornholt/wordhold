import { scanWcag22AaViolations } from '@davidvornholt/a11y-testing/axe';
import { expect, test } from '@playwright/test';
import { assertNoAccessibilityViolations } from './a11y-assertions';

// How a practice card moves from typing to its verdict. The letters move
// here, so motion stays on.

// The frames it takes for a word's letters to come to rest, with room.
const SETTLED_FRAMES = 40;

// How far a kept letter may be drawn from where it was typed in the first
// frame that shows the right word, in pixels: by then it has moved for one
// frame towards its place in that word, which is set wider than what is
// typed.
const KEPT_AT_FIRST = 3;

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

// Missed answers with a letter swapped for another, so the right word has
// as many letters. `kept` are the characters that are right letters, and
// `later` is how far one may end up from where it was typed, in pixels: a
// word that stands is set wider than what is typed, and wider again at
// each space. Letters measured as a standing word instead of as the typed
// text would start that much off after three spaces.
const missed = [
  { typed: 'memroy', right: 'memory', kept: [0, 1, 2, 5], later: 8 },
  {
    typed: 'to go far awoy',
    right: 'to go far away',
    kept: [0, 1, 3, 4, 6, 7, 8, 10, 11, 13],
    later: 24,
  },
];

for (const { typed: wrong, right, kept, later } of missed) {
  test(`the letters of "${wrong}" that were right stay where they were typed`, async ({
    page,
  }) => {
    await page.goto(
      `/?state=practice-session&words=${encodeURIComponent(right)}`,
    );
    const answer = page.getByLabel('Deine Antwort');
    await answer.fill(wrong);
    // Where the line draws the letters that are right.
    const typed = await page
      .locator('.typed-text')
      .evaluate((drawn, places) => {
        const text = drawn.firstChild;
        return places.map((index) => {
          const letter = document.createRange();
          if (text) {
            letter.setStart(text, index);
            letter.setEnd(text, index + 1);
          }
          return letter.getBoundingClientRect().left;
        });
      }, kept);
    // Where those letters of the right word are, frame by frame, once it
    // stands. Those that were missing are outlines and are left out.
    await page.evaluate(() => {
      const frames: Array<ReadonlyArray<number>> = [];
      const watch = () => {
        const letters = [
          ...document.querySelectorAll<HTMLElement>(
            '[data-answer-word] .letter:not(.letter-hollow)',
          ),
        ];
        if (letters.length > 0) {
          frames.push(
            letters
              .filter((letter) => letter.style.visibility !== 'hidden')
              .map((letter) => letter.getBoundingClientRect().left),
          );
        }
        requestAnimationFrame(watch);
      };
      watch();
      Object.defineProperty(globalThis, '__keptFrames', { get: () => frames });
    });

    await answer.press('Enter');
    await expect(page.getByText('Noch nicht sicher')).toBeVisible();
    await expect
      .poll(
        async () =>
          (await page.evaluate(global<Array<Array<number>>>, '__keptFrames'))
            .length,
      )
      .toBeGreaterThan(SETTLED_FRAMES);
    const frames = await page.evaluate(
      global<Array<Array<number>>>,
      '__keptFrames',
    );
    // The first reading is left out. It is taken in the step of a frame in
    // which the engine has built the letters and not yet put them where
    // they were typed, which it does before that frame is drawn.
    for (const [number, frame] of frames.slice(1).entries()) {
      // All of them are seen in every frame, each where it was typed.
      expect(frame).toHaveLength(typed.length);
      for (const [index, left] of frame.entries()) {
        expect(Math.abs(left - (typed[index] ?? 0))).toBeLessThan(
          number === 0 ? KEPT_AT_FIRST : later,
        );
      }
    }
  });
}
