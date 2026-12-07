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

test('the words keep clear of the way out in a narrow window', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/?state=practice-session');
  await page.getByLabel('Deine Antwort').fill('wrong');
  await page.getByRole('button', { name: 'Prüfen' }).click();
  await page.getByLabel('Schreib die Antwort ab').fill('memory');
  await page.getByRole('button', { name: 'Weiter' }).click();
  // The longest the words get: a count and the cards for the after-round.
  const progress = await page
    .getByText('1 von 2 Karten bearbeitet · 1 für die Nachrunde')
    .boundingBox();
  // The fixture's way out is a button; in the app it is a link.
  const back = await page.getByText('Übersicht', { exact: true }).boundingBox();
  if (!(progress && back)) {
    throw new Error('The progress or the way out is not on the page.');
  }
  expect(progress.x).toBeGreaterThanOrEqual(0);
  expect(progress.x + progress.width).toBeLessThanOrEqual(320);
  expect(progress.y).toBeGreaterThanOrEqual(back.y + back.height);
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

test('a summary says how the round went in numbers where its bar cannot be drawn', async ({
  page,
}) => {
  await page.goto('/?state=practice-complete-one-card');
  // Both counts stand with their labels.
  const count = (label: string) =>
    page
      .getByRole('term')
      .filter({ hasText: label })
      .locator('xpath=following-sibling::dd');
  await expect(page.getByText('Auf Anhieb richtig')).toBeVisible();
  await expect(page.getByText('Nach Fehlern richtig')).toBeVisible();
  await expect(count('Auf Anhieb richtig')).toBeVisible();
  await expect(count('Auf Anhieb richtig')).toHaveText('1');
  await expect(count('Nach Fehlern richtig')).toBeVisible();
  await expect(count('Nach Fehlern richtig')).toHaveText('0');
  // The bar and the marks that key it to the numbers are all left out.
  const stretches = page.locator('[data-stretch]');
  const marks = page.locator('[data-figure-mark]');
  await expect(stretches).toHaveCount(3);
  await expect(marks).toHaveCount(2);
  for (const drawn of [...(await stretches.all()), ...(await marks.all())]) {
    await expect(drawn).toBeHidden();
  }
});
