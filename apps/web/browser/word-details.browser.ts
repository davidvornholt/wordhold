import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { expectControlEdgesAtThreeToOne } from './contrast';
import {
  entryRow,
  follow,
  intro,
  nativeField,
  openEntry,
  openVocabulary,
  select,
  targetField,
  wordListCourse,
} from './course-library';
import { modelAnswers } from './fake-providers/script';
import { test } from './journey';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// A sentence made up for this file, so the fake model's script matches only
// its own request.
const rewritten = 'We packed our bags for Lake Wanaka.';
const rewrittenTranslation = 'Wir packten unsere Taschen für den Lake Wanaka.';

const editNotice = (page: Page) =>
  page.getByRole('status', { name: 'Status beim Bearbeiten' });
const editButton = (page: Page, name: string) =>
  page
    .getByRole('dialog', { name })
    .getByRole('button', { exact: true, name: 'Bearbeiten' });

// Editing starts in the word's fields, and cancelling changes nothing. A
// spelling another word has is pointed out before saving, and the saved
// word keeps its row.
const aWordIsCorrected = async (page: Page) => {
  const dialog = await openEntry(page, 'the referee');
  const edit = editButton(page, 'the referee');
  await edit.click();
  await expect(targetField(page)).toBeFocused();
  await expect(targetField(page)).toHaveValue('the referee');
  await expect(nativeField(page)).toHaveValue('der Schiedsrichter');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(edit).toBeFocused();
  await expect(editNotice(page)).toHaveText('');

  await edit.click();
  await targetField(page).fill('memory');
  await expect(
    dialog.getByText(
      '„memory“ ist schon in Green Line 3 · Unit 3 – Holidays, mit anderer Schreibweise oder anderem Beispielsatz.',
    ),
  ).toBeVisible();
  await targetField(page).fill('the umpire');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  const renamed = page.getByRole('dialog', { name: 'the umpire' });
  await expect(editNotice(page)).toHaveText('„the umpire“ gespeichert.');
  await expect(editButton(page, 'the umpire')).toBeFocused();
  await expect(renamed.getByText('der Schiedsrichter')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(renamed).toBeHidden();
  await expect(entryRow(page, 'the umpire')).toBeFocused();
};

// A stored example needs no review; a rewritten one gets a translation from
// the model to check before saving.
const anExampleIsRewritten = async (page: Page) => {
  await modelAnswers(rewritten, { native: rewrittenTranslation });
  const dialog = await openEntry(page, 'memory');
  await editButton(page, 'memory').click();
  const sentence = dialog.getByRole('textbox', {
    exact: true,
    name: 'Beispielsatz (optional)',
  });
  const translation = dialog.getByRole('textbox', {
    name: 'Deutsche Übersetzung des Beispielsatzes',
  });
  await expect(sentence).toHaveValue('That trip to Wanaka is a happy memory.');
  await expect(translation).toHaveValue(
    'Diese Reise nach Wanaka ist eine schöne Erinnerung.',
  );
  await expect(dialog.getByText('Übersetzung mit KI erzeugt')).toHaveCount(0);
  await sentence.fill(rewritten);
  await expect(translation).toHaveValue('');
  await sentence.blur();
  await expect(translation).toHaveValue(rewrittenTranslation);
  await expect(
    dialog.getByText(
      'Übersetzung mit KI erzeugt. Prüfe sie vor dem Speichern.',
    ),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(editNotice(page)).toHaveText('„memory“ gespeichert.');
  // The details keep showing the old example, even opened again, until the
  // page loads anew (reported as an app bug), so the saved one is checked
  // after a reload.
  await page.keyboard.press('Escape');
  await page.reload();
  await openEntry(page, 'memory');
  await expect(dialog.getByText(rewritten)).toBeVisible();
  await page.keyboard.press('Escape');
};

// A deleted word leaves the list and the selection, after a warning.
const aWordIsDeleted = async (page: Page) => {
  await select(page, 'memory');
  await select(page, 'the umpire');
  await expect(page.getByText('2 Vokabeln ausgewählt')).toBeVisible();
  const dialog = await openEntry(page, 'memory');
  const remove = dialog.getByRole('button', { name: 'Löschen' });
  await remove.click();
  const confirm = dialog.getByRole('button', { name: 'Endgültig löschen' });
  await expect(confirm).toBeFocused();
  await expect(
    dialog.getByText(
      'Löschen entfernt auch den Lernstand und alle bisherigen Antworten.',
      { exact: false },
    ),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Behalten' }).click();
  await expect(remove).toBeFocused();
  await remove.click();
  await confirm.click();
  await expect(dialog).toBeHidden();
  await expect(intro(page)).toBeFocused();
  await expect(entryRow(page, 'memory')).toHaveCount(0);
  await expect(page.getByText('1 Vokabel ausgewählt')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.reload();
  await expect(entryRow(page, 'the umpire')).toBeVisible();
  await expect(entryRow(page, 'memory')).toHaveCount(0);
};

// Deleting a unit's last word hands focus to adding new ones.
const aUnitsLastWordIsDeleted = async (page: Page) => {
  await follow(page, 'Englisch');
  await follow(page, 'Green Line 3');
  await follow(page, 'Unit 6 – Travel');
  const dialog = await openEntry(page, 'the ferry');
  await dialog.getByRole('button', { name: 'Löschen' }).click();
  await dialog.getByRole('button', { name: 'Endgültig löschen' }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Vokabeln hinzufügen' }),
  ).toBeFocused();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

test('a word is corrected, given a new example and deleted from its details', async ({
  page,
  signUp,
}) => {
  const pageErrors: Array<string> = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await signUp({ courses: [wordListCourse] });
  await openVocabulary(page);
  await aWordIsCorrected(page);
  await anExampleIsRewritten(page);
  await aWordIsDeleted(page);
  await aUnitsLastWordIsDeleted(page);
  expect(pageErrors).toEqual([]);
});
