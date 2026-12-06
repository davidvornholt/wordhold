import { scanWcag22AaViolations } from '@davidvornholt/a11y-testing/axe';
import { expect, test } from '@playwright/test';
import { assertNoAccessibilityViolations } from './a11y-assertions';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// A rule gives way around the tail of a letter: a piece of the page lies
// over the rule there. Where a word stands on no rule, the piece has no
// color.
const gapColor = (gap: Element): string =>
  getComputedStyle(gap, '::before').backgroundColor;
const NO_COLOR = 'rgba(0, 0, 0, 0)';
// What paints the gaps under what is typed.
const gapsPainted = /linear-gradient/u;

test('the rule under a title gives way to the tail of a letter', async ({
  page,
}) => {
  await page.goto('/?state=unit');

  // Of the title's letters, only the y hangs below the rule.
  const title = page.getByRole('heading', {
    level: 1,
    name: 'Unit 3 – Holidays',
  });
  const gap = title.locator('.tail-gap');
  await expect(gap).toHaveCount(1);
  const pageColor = await page.evaluate(
    () => getComputedStyle(document.body).backgroundColor,
  );
  expect(await gap.evaluate(gapColor)).toBe(pageColor);

  // A word in the list stands on a hairline, and its tail hangs over that.
  const listed = page
    .getByRole('listitem')
    .filter({ hasText: 'memory' })
    .locator('.tail-gap');
  await expect(listed).toHaveCount(1);
  expect(await listed.evaluate(gapColor)).toBe(NO_COLOR);
});

test('the answer line gives way to the tails of what is typed', async ({
  page,
}) => {
  await page.goto('/?state=practice-session');
  const answer = page.getByLabel('Deine Antwort');
  const gaps = page.locator('.typed-gaps');
  await expect(gaps).toHaveCSS('background-image', 'none');

  await answer.fill('happy');
  await expect(gaps).toHaveCSS('background-image', gapsPainted);
  // The line draws the answer itself to know its tails. Only the field is
  // read.
  await expect(page.locator('[aria-hidden="true"] .typed-text')).toHaveText(
    'happy',
  );
  await expect(answer).toHaveValue('happy');
  assertNoAccessibilityViolations(await scanWcag22AaViolations(page));

  await answer.fill('');
  await expect(gaps).toHaveCSS('background-image', 'none');
});
