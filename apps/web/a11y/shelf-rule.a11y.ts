import { expect, test as it, test } from '@playwright/test';

// The rule under a word comes with the word's letters. The letters move
// here, so motion stays on.

// The rule is drawn over the whole width of its shelf.
const wholeRule = /^100%/u;

type RuleFrame = {
  // How many of the word's letters are seen.
  readonly letters: number;
  // How much of the shelf's width its rule is drawn over, from 0 to 1.
  readonly drawn: number;
};

test('the rule of a word is drawn as its letters drop in', async ({ page }) => {
  // Every frame of the title's shelf from the first one it is on the page.
  await page.addInitScript(() => {
    const frames: Array<RuleFrame> = [];
    const watch = () => {
      const shelf = document.querySelector<HTMLElement>('h1 .shelf');
      if (shelf) {
        const [length = '0'] =
          getComputedStyle(shelf).backgroundSize.split(' ');
        const size = Number.parseFloat(length);
        frames.push({
          letters: [...shelf.querySelectorAll<HTMLElement>('.letter')].filter(
            (letter) => getComputedStyle(letter).visibility !== 'hidden',
          ).length,
          drawn: length.endsWith('%')
            ? size / 100
            : size / shelf.getBoundingClientRect().width,
        });
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
    Object.defineProperty(globalThis, '__ruleFrames', { get: () => frames });
  });
  await page.goto('/?state=unit');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Unit 3 – Holidays' }),
  ).toBeVisible();
  const frames = () =>
    page.evaluate(
      () => Reflect.get(globalThis, '__ruleFrames') as Array<RuleFrame>,
    );
  // The whole rule is drawn in the end.
  await expect.poll(async () => (await frames()).at(-1)?.drawn).toBe(1);

  const seen = await frames();
  // No rule stands there waiting for its letters.
  const waiting = seen.filter((frame) => frame.letters === 0);
  expect(waiting.length).toBeGreaterThan(0);
  for (const frame of waiting) {
    expect(frame.drawn).toBe(0);
  }
  // It grows from the left and never shrinks.
  for (const [index, frame] of seen.entries()) {
    expect(frame.drawn).toBeGreaterThanOrEqual(seen[index - 1]?.drawn ?? 0);
  }
});

// A shelf that carries several words has no word to grow with: its rule
// comes whole, with the first word that stands on it.
test('a shelf that carries several words comes whole with its first word', async ({
  page,
}) => {
  await page.goto('/?state=practice-session');
  const shelf = page.getByRole('list', { name: 'Geübt', includeHidden: true });
  await expect(shelf).toBeHidden();
  const answer = page.getByLabel('Deine Antwort');
  await answer.fill('memory');
  await answer.press('Enter');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(shelf).toBeVisible();
  await expect(shelf).toHaveCSS('background-size', wholeRule);
});

test.describe('with less motion', () => {
  it.use({ contextOptions: { reducedMotion: 'reduce' } });

  it('the rule stands with its word at once', async ({ page }) => {
    await page.goto('/?state=unit');
    const title = page.getByRole('heading', {
      level: 1,
      name: 'Unit 3 – Holidays',
    });
    await expect(title.locator('.letter').first()).toBeVisible();
    await expect(title.locator('.shelf')).toHaveCSS(
      'background-size',
      wholeRule,
    );
    expect(
      await title
        .locator('.shelf')
        .evaluate((shelf) => shelf.getAnimations().length),
    ).toBe(0);
  });
});
