import { expect, test } from '@playwright/test';

const firstUnitDragHandlePattern = /Unit 3 – Holidays ziehen/u;

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// Playwright's Page type reaches this file only through the test fixtures.
type Page = Parameters<Parameters<typeof test>[2]>[0]['page'];

const fixture = (page: Page) => page.locator('body');

// Counts how often the way back is taken from now on. A fixture changes by
// loading a page, which takes a moment, so looking at the page right after
// a key cannot tell that the key did nothing. The count can: it is 0 only
// on the page that was watched and only if its way back was never taken.
const watchWayBack = (page: Page) =>
  page.evaluate(() => {
    Reflect.set(globalThis, '__wayBackTaken', 0);
    document
      .querySelector('[data-back-link]')
      ?.addEventListener('click', () => {
        Reflect.set(
          globalThis,
          '__wayBackTaken',
          (Reflect.get(globalThis, '__wayBackTaken') as number) + 1,
        );
      });
  });
const wayBackTaken = (page: Page) =>
  page.evaluate(() => Reflect.get(globalThis, '__wayBackTaken') as unknown);

test('Escape takes the way back of a page', async ({ page }) => {
  await page.goto('/?state=course');
  await expect(page.getByRole('button', { name: 'Übersicht' })).toHaveAttribute(
    'aria-keyshortcuts',
    'Escape',
  );
  await page.keyboard.press('Escape');
  await expect(fixture(page)).toHaveAttribute('data-fixture', 'dashboard');
});

test('Escape leaves a practice round only while no answer is typed', async ({
  page,
}) => {
  await page.goto('/?state=practice');
  const answer = page.getByLabel('Deine Antwort');
  await expect(answer).toBeFocused();
  await watchWayBack(page);
  await answer.fill('mem');
  await page.keyboard.press('Escape');
  expect(await wayBackTaken(page)).toBe(0);
  await expect(answer).toHaveValue('mem');

  // The answer is as unsent with the keyboard on the key beside it.
  await page.getByRole('button', { name: 'Prüfen' }).focus();
  await page.keyboard.press('Escape');
  expect(await wayBackTaken(page)).toBe(0);
  await expect(answer).toHaveValue('mem');

  await answer.fill('');
  await page.keyboard.press('Escape');
  await expect(fixture(page)).toHaveAttribute('data-fixture', 'dashboard');
});

test('Escape with another key held does not go back', async ({ page }) => {
  await page.goto('/?state=course');
  await watchWayBack(page);
  await page.keyboard.press('Shift+Escape');
  expect(await wayBackTaken(page)).toBe(0);
});

test('Escape closes an open dialog and goes back only when pressed again', async ({
  page,
}) => {
  await page.goto('/?state=vocabulary');
  await watchWayBack(page);
  await page.getByRole('button', { exact: true, name: 'memory' }).click();
  const dialog = page.getByRole('dialog', { name: 'memory' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(await wayBackTaken(page)).toBe(0);

  await page.keyboard.press('Escape');
  await expect(fixture(page)).toHaveAttribute('data-fixture', 'course');
});

test('Escape closes an open menu and stays on the page', async ({ page }) => {
  await page.goto('/?state=vocabulary');
  await watchWayBack(page);
  await page.getByLabel('memory auswählen').check();
  const button = page.getByRole('button', { name: 'Weitere Aktionen' });
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  expect(await wayBackTaken(page)).toBe(0);
});

test('Escape in a ticked box does not go back', async ({ page }) => {
  await page.goto('/?state=vocabulary');
  await watchWayBack(page);
  const box = page.getByLabel('memory auswählen');
  await box.check();
  await box.focus();
  await page.keyboard.press('Escape');
  expect(await wayBackTaken(page)).toBe(0);
  await expect(box).toBeChecked();
});

test('Escape drops a unit that is being moved and stays on the page', async ({
  page,
}) => {
  await page.goto('/?state=book');
  await watchWayBack(page);
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  const handle = page.getByRole('button', { name: firstUnitDragHandlePattern });
  await handle.focus();
  await handle.press('Space');
  await expect(handle).toHaveAttribute('aria-pressed', 'true');
  // The keyboard sensor listens for keys only from a timeout set when the
  // move starts. A timeout set now runs after that one.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)));
  await page.keyboard.press('Escape');
  await expect(handle).not.toHaveAttribute('aria-pressed', 'true');
  expect(await wayBackTaken(page)).toBe(0);
});
