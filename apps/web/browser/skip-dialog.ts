import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { holdServerFunction } from './course-library';
import { holdServerCalls } from './new-vocabulary';

// The dialog that skips a selection's learning pass, opened from the
// vocabulary list's menu.

const undoAction = /^Rückgängig/u;

export const openSkipDialog = async (page: Page) => {
  await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
  const item = page.getByRole('menuitem', {
    exact: true,
    name: 'Kennenlernen überspringen',
  });
  await expect(item).toHaveAttribute('aria-haspopup', 'dialog');
  await item.click();
  return page.getByRole('dialog', { name: 'Kennenlernen überspringen' });
};

// Pressing Escape is no user activation, so the browser closes the dialog on
// a second Escape while a skip is being saved (see Modal). The skip still
// finishes, and the dialog can't be chosen again until the page has
// reloaded. The next opening must not offer to undo the skip. The selection
// holds one word, open both ways round.
export const skipWhileTheDialogCloses = async (
  page: Page,
  saved: () => Promise<boolean>,
) => {
  const dialog = page.getByRole('dialog', {
    name: 'Kennenlernen überspringen',
  });
  const toTarget = dialog.getByRole('region', { name: 'Deutsch → Englisch' });
  const toNative = dialog.getByRole('region', { name: 'Englisch → Deutsch' });
  const saves = await holdServerCalls(page, (body) =>
    body.includes('"cardIds"'),
  );
  await openSkipDialog(page);
  const skipHoliday = toNative.getByRole('button', {
    name: '1 Vokabel überspringen · Englisch → Deutsch',
  });
  await skipHoliday.click();
  const saving = toNative.getByRole('button', {
    name: 'Wird gespeichert … · Englisch → Deutsch',
  });
  await expect(saving).toBeDisabled();
  // Until the browser moves focus off the disabled button, a key pressed
  // there goes nowhere.
  await expect(saving).not.toBeFocused();
  // The browser hides the dialog at once and tells the page a frame later.
  // The skip has to finish after the page has heard of the close.
  const listener = await dialog.evaluateHandle((element) => ({
    closed: new Promise<void>((resolve) => {
      element.addEventListener('close', () => resolve(), { once: true });
    }),
  }));
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await listener.evaluate(({ closed }) => closed);
  expect(saves.held()).toBe(1);
  const reload = await holdServerFunction(page, 'listCourseVocabulary');
  await saves.release();
  await expect.poll(saved).toBe(true);
  await expect.poll(reload.held).toBe(1);
  // Until the skip settles with the page's reload, the closed dialog keeps
  // its content, so the menu holds the skip back.
  const settling = page.locator('dialog', {
    hasText: 'Kennenlernen überspringen',
  });
  await expect(settling).toHaveCount(1);
  await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
  const skipItem = page.getByRole('menuitem', {
    exact: true,
    name: 'Kennenlernen überspringen',
  });
  await expect(skipItem).toBeFocused();
  await expect(skipItem).toHaveAttribute('aria-disabled', 'true');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.keyboard.press('Enter');
  await expect(skipItem).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(skipItem).toHaveCount(0);
  await reload.release();
  await expect(settling).toHaveCount(0);

  await openSkipDialog(page);
  await expect(toNative).toContainText('Schon kennengelernt');
  await expect(dialog.getByRole('button', { name: undoAction })).toHaveCount(0);
  await expect(
    toTarget.getByRole('button', {
      name: '1 Vokabel überspringen · Deutsch → Englisch',
    }),
  ).toBeVisible();
};
