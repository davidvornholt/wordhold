import { expect, test } from '@playwright/test';

test.use({
  contextOptions: { forcedColors: 'active', reducedMotion: 'reduce' },
});

// Forced colors, such as a high-contrast theme of Windows, paint every
// background in the page's color. What a practice round draws as a
// background has to be there another way.

test('a round shows how far it is in words where its bar cannot be drawn', async ({
  page,
}) => {
  await page.goto('/?state=practice-session');
  const progress = page.getByText('0 von 2 Karten bearbeitet');
  await expect(progress).toBeVisible();
  // Not the one pixel that text for assistive technology alone takes.
  expect((await progress.boundingBox())?.width).toBeGreaterThan(100);
  await expect(page.locator('[data-stretch]').first()).toBeHidden();
});

test('the line to type on keeps its rule', async ({ page }) => {
  await page.goto('/?state=practice-session');
  await expect(page.getByLabel('Deine Antwort')).toBeFocused();
  await page.getByRole('button', { name: 'Weiß ich nicht' }).focus();
  const colors = await page.locator('.word-line-rule').evaluate((rule) => ({
    rule: getComputedStyle(rule).backgroundColor,
    text: getComputedStyle(document.body).color,
    page: getComputedStyle(document.body).backgroundColor,
  }));
  expect(colors.rule).toBe(colors.text);
  expect(colors.rule).not.toBe(colors.page);
});
