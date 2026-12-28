import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { failOnPageErrors } from '@davidvornholt/browser-testing/page-errors';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { expectControlEdgesAtThreeToOne } from './contrast';
import {
  deleteItem,
  entryRow,
  menuButton,
  moveItem,
  openCourse,
  openEntry,
  select,
  selectionNotice,
} from './course-library';
import { test } from './journey';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const termCount = /^\d+ Begriffe/u;
const keyPointText = 'Er wird bei der Reaktion nicht verbraucht.';
const newDefinition = 'Ein Stoff, der eine Reaktion beschleunigt.';
const rederived =
  'Mit der neuen Definition werden die Kernpunkte neu abgeleitet.';

const editNotice = (page: Page) =>
  page.getByRole('status', { name: 'Status beim Bearbeiten' });

// A term is renamed only to a name no other term has, and a new definition
// drops the key points drawn from the old one.
const aNewDefinitionDropsTheKeyPoints = async (page: Page) => {
  const dialog = await openEntry(page, 'Katalysator');
  const keyPoint = dialog.getByText(keyPointText);
  await expect(keyPoint).toBeVisible();
  await dialog.getByRole('button', { exact: true, name: 'Bearbeiten' }).click();
  const term = dialog.getByRole('textbox', { exact: true, name: 'Begriff' });
  const definition = dialog.getByRole('textbox', {
    exact: true,
    name: 'Definition',
  });
  await expect(term).toBeFocused();
  await term.fill('Enzym');
  await expect(
    dialog.getByText('„Enzym“ ist schon eingetragen.'),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Speichern' }),
  ).toBeDisabled();
  await term.fill('Katalysator');
  await expect(dialog.getByText(rederived)).toHaveCount(0);
  await definition.fill(newDefinition);
  await expect(dialog.getByText(rederived)).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  await definition.press('Enter');
  await expect(editNotice(page)).toHaveText('„Katalysator“ gespeichert.');
  await expect(dialog.getByText(newDefinition)).toBeVisible();
  await expect(keyPoint).toHaveCount(0);
  await expect(
    dialog.getByRole('button', { name: 'Kernpunkte bestimmen' }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.keyboard.press('Escape');
};

// A definition keeps the lines it is written in, in its details and in the
// list.
const aDefinitionKeepsItsLines = async (page: Page) => {
  const dialog = await openEntry(page, 'Isotop');
  await dialog.getByRole('button', { exact: true, name: 'Bearbeiten' }).click();
  const definition = dialog.getByRole('textbox', {
    exact: true,
    name: 'Definition',
  });
  const firstLine =
    'Atome desselben Elements mit gleicher Protonenzahl, aber unterschiedlicher Neutronenzahl.';
  const secondLine = 'Beispiel: Kohlenstoff-12 und Kohlenstoff-14.';
  await definition.fill(firstLine);
  await definition.press('Shift+Enter');
  await definition.pressSequentially(secondLine);
  await definition.press('Enter');
  await expect(editNotice(page)).toHaveText('„Isotop“ gespeichert.');
  // innerText keeps a line break only where the page shows one.
  const shown = `${firstLine}\n${secondLine}`;
  await expect(dialog.getByText(secondLine)).toHaveJSProperty(
    'innerText',
    shown,
  );
  await dialog.getByRole('button', { name: 'Schließen' }).click();
  await expect(dialog).toBeHidden();
  const row = page
    .getByRole('listitem')
    .filter({ has: entryRow(page, 'Isotop') });
  await expect(row.getByText(secondLine)).toHaveJSProperty('innerText', shown);
};

// A deleted term hands focus to the count of those left.
const aDeletedTermHandsOnFocus = async (page: Page) => {
  const summary = page.getByText(termCount);
  await expect(summary).toHaveText('4 Begriffe · 1 noch kennenlernen');
  const dialog = await openEntry(page, 'Enzym');
  await dialog.getByRole('button', { name: 'Löschen' }).click();
  await dialog.getByRole('button', { name: 'Endgültig löschen' }).click();
  await expect(dialog).toBeHidden();
  await expect(summary).toBeFocused();
  await expect(summary).toHaveText('3 Begriffe · 1 noch kennenlernen');
  await expect(entryRow(page, 'Enzym')).toHaveCount(0);
};

// A subject is one list, so a selection can only be deleted.
const aSelectionCanOnlyBeDeleted = async (page: Page) => {
  await select(page, 'Katalysator');
  await menuButton(page).click();
  await expect(deleteItem(page)).toBeVisible();
  await expect(moveItem(page)).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await deleteItem(page).click();
  await page
    .getByRole('dialog', { name: '1 Begriff löschen?' })
    .getByRole('button', { name: 'Endgültig löschen' })
    .click();
  await expect(selectionNotice(page)).toHaveText('1 Begriff gelöscht.');
  await expect(entryRow(page, 'Katalysator')).toHaveCount(0);
};

test('terms are corrected, keep their lines and are deleted', async ({
  page,
  signUp,
}) => {
  await signUp({
    courses: [
      {
        kind: 'terms',
        name: 'Chemie',
        terms: [
          {
            term: 'Katalysator',
            definition: 'Ein Stoff, der eine Reaktion ermöglicht.',
            keyPoints: [keyPointText],
            progress: 'known',
          },
          {
            term: 'Enzym',
            definition: 'Ein Eiweiß, das eine Reaktion beschleunigt.',
            keyPoints: ['ein Eiweiß'],
            progress: 'known',
          },
          {
            term: 'Isotop',
            definition: 'Atome desselben Elements.',
            keyPoints: ['desselben Elements'],
            progress: 'known',
          },
          {
            term: 'Molekül',
            definition: 'Mehrere verbundene Atome.',
            keyPoints: ['verbundene Atome'],
            progress: 'unmet',
          },
        ],
      },
    ],
  });
  await openCourse(page, 'Chemie');
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  await aNewDefinitionDropsTheKeyPoints(page);
  await aDefinitionKeepsItsLines(page);
  await aDeletedTermHandsOnFocus(page);
  await aSelectionCanOnlyBeDeleted(page);
  await expect(failOnPageErrors(page)).resolves.toBeUndefined();
});
