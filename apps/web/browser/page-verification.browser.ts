import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { modelAnswers } from './fake-providers/script';
import { test } from './journey';
import {
  bookPicker,
  chosen,
  filing,
  importedEntries,
  ledgerRows,
  textbookCourse,
  travelPage,
  unitPicker,
  writeReadPage,
} from './page-readings';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const unitChangeLabel = /^Einheit ab Eintrag/u;
const unitTwo = /^Unit 2 /u;
const unitThree = /^Unit 3 /u;

// Enter moves down a column of the ledger, Shift+Enter up, and neither
// imports the page, not even from its last row.
const walkTheLedgerByKeyboard = async (page: Page, pageId: string) => {
  const rows = ledgerRows(page);
  const firstTerm = rows.first().getByLabel('Englisch');
  await firstTerm.focus();
  await firstTerm.press('Enter');
  await expect(rows.nth(1).getByLabel('Englisch')).toBeFocused();
  await page.keyboard.press('Shift+Enter');
  await expect(firstTerm).toBeFocused();
  const firstSentence = rows
    .first()
    .getByLabel('Beispielsatz', { exact: true });
  await firstSentence.focus();
  await firstSentence.press('Enter');
  await expect(
    rows.nth(1).getByLabel('Beispielsatz', { exact: true }),
  ).toBeFocused();
  await expect(firstSentence).toHaveValue('The journey takes three hours.');
  const lastTerm = rows.last().getByLabel('Englisch');
  await lastTerm.focus();
  await lastTerm.press('Enter');
  await expect(lastTerm).toBeFocused();
  await expect(page).toHaveURL(`/pages/${pageId}/verify`);
};

// The model translates a rewritten printed example and writes the missing
// ones, for the whole page at once or for one row.
const completeTheExamples = async (page: Page) => {
  const rows = ledgerRows(page);
  const checklist = page.getByRole('region', { name: 'Vor dem Import' });
  const firstSentence = rows
    .first()
    .getByLabel('Beispielsatz', { exact: true });
  const firstTranslation = rows
    .first()
    .getByLabel('Deutsche Übersetzung des Beispielsatzes');
  await expect(firstTranslation).toHaveValue('Die Reise dauert drei Stunden.');
  await firstSentence.fill('The journey to Lundy takes two hours.');
  await expect(firstTranslation).toHaveValue('');
  await firstSentence.blur();
  await expect(firstTranslation).toHaveValue(
    'Die Reise nach Lundy dauert zwei Stunden.',
  );
  await firstTranslation.fill('Die Fahrt nach Lundy dauert zwei Stunden.');
  await expect(firstTranslation).toHaveValue(
    'Die Fahrt nach Lundy dauert zwei Stunden.',
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  // The status line takes over from the button, so focus stays in place,
  // and no row takes the cursor, which would scroll the page as each
  // sentence lands.
  await expect(
    checklist.getByText('2 Einträge ohne Beispielsatz'),
  ).toBeVisible();
  await checklist
    .getByRole('button', { name: 'Beispielsätze erzeugen' })
    .click();
  const bulkStatus = checklist.getByText('2 Beispielsätze erzeugt.');
  await expect(bulkStatus).toBeVisible();
  await expect(bulkStatus).toBeFocused();
  await expect(page.getByText('ohne Beispielsatz')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Beispielsatz erzeugen' }),
  ).toHaveCount(0);
  await expect(
    rows.nth(3).getByLabel('Beispielsatz', { exact: true }),
  ).toHaveValue('The lighthouse keeper waves at us.');
  await expect(page.locator('input:focus, textarea:focus')).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  // A single row's sentence leaves the cursor on its translation to check.
  await modelAnswers('tide table', {
    sentences: [
      {
        target: 'The tide table hangs by the door.',
        native: 'Die Gezeitentafel hängt neben der Tür.',
      },
    ],
  });
  const tideRow = rows.nth(7);
  const tideSentence = tideRow.getByLabel('Beispielsatz', { exact: true });
  await tideSentence.fill('');
  await tideRow.getByRole('button', { name: 'Beispielsatz erzeugen' }).click();
  await expect(tideSentence).toHaveValue('The tide table hangs by the door.');
  const tideTranslation = tideRow.getByLabel(
    'Deutsche Übersetzung des Beispielsatzes',
  );
  await expect(tideTranslation).toHaveValue(
    'Die Gezeitentafel hängt neben der Tür.',
  );
  await expect(tideTranslation).toBeFocused();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

// From entry 7 on, the page moves on to the book's next unit. The cursor
// goes to the new run's picker in case the page moved somewhere else.
const moveOnToTheNextUnit = async (page: Page) => {
  const splitAtSeven = page.getByRole('button', {
    name: 'Andere Einheit ab Eintrag 7',
  });
  await splitAtSeven.click();
  const laterUnit = unitPicker(page, 'Einheit ab Eintrag 7');
  await expect(laterUnit).toBeFocused();
  await expect(chosen(laterUnit)).toHaveText(unitThree);
  await expect(chosen(unitPicker(page))).toHaveText(unitTwo);
  await expect(
    page.getByRole('list', { name: 'Unit 2: Einträge 1–6' }),
  ).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Unit 3: Einträge 7–12' }),
  ).toBeVisible();
  // A run's first row starts it already, so it offers no split.
  await expect(splitAtSeven).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  // An added entry joins the last run, and lifting the unit change puts
  // every row back into the page's unit.
  await page.getByRole('button', { name: 'Eintrag hinzufügen' }).click();
  await expect(ledgerRows(page).last().getByLabel('Englisch')).toBeFocused();
  await expect(
    page.getByRole('list', { name: 'Unit 3: Einträge 7–13' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Einheitenwechsel ab Eintrag 7 aufheben' })
    .click();
  await expect(
    page.getByRole('list', { name: 'Unit 2: Einträge 1–13' }),
  ).toBeVisible();
  await expect(page.getByLabel(unitChangeLabel)).toHaveCount(0);
  await expect(splitAtSeven).toBeFocused();

  await page.getByRole('button', { name: 'Eintrag 13 entfernen' }).click();
  await splitAtSeven.click();
};

test('a read page is checked row by row and imported into two units', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({ courses: [textbookCourse()] });
  const pageId = await database(
    writeReadPage({
      ownerId: member.userId,
      courseName: 'Englisch',
      reading: travelPage,
    }),
  );
  await modelAnswers('journey to Lundy takes two hours', {
    native: 'Die Reise nach Lundy dauert zwei Stunden.',
  });
  await modelAnswers('lighthouse keeper', {
    sentences: [
      {
        target: 'The lighthouse keeper waves at us.',
        native: 'Der Leuchtturmwärter winkt uns zu.',
      },
    ],
  });
  await modelAnswers('tide table', {
    sentences: [
      {
        target: 'Check the tide table first.',
        native: 'Sieh zuerst in die Gezeitentafel.',
      },
    ],
  });

  // The page starts in the book that received words last, in the unit its
  // heading names, without taking the cursor.
  await page.goto(`/pages/${pageId}/verify`);
  await expect(chosen(bookPicker(page))).toHaveText('Green Line 3');
  await expect(chosen(unitPicker(page))).toHaveText(unitTwo);
  await expect(unitPicker(page)).not.toBeFocused();
  await expect(
    page.getByRole('list', { name: 'Unit 2: Einträge 1–12' }),
  ).toBeVisible();
  await expect(page.getByLabel(unitChangeLabel)).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  await walkTheLedgerByKeyboard(page, pageId);

  // The checklist jumps to the line the model was unsure of.
  await page
    .getByRole('region', { name: 'Vor dem Import' })
    .getByRole('button', { name: '1 unsicher gelesen – zum nächsten springen' })
    .click();
  const uncertainTerm = ledgerRows(page).nth(3).getByLabel('Englisch');
  await expect(uncertainTerm).toBeFocused();
  await expect(uncertainTerm).toHaveValue('lighthouse keeper');
  await expect(uncertainTerm).toBeInViewport();
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  await completeTheExamples(page);
  await moveOnToTheNextUnit(page);

  await page.getByRole('button', { name: '12 Einträge importieren' }).click();
  await expect(page).toHaveURL('/');
  expect(filing(await database(importedEntries(pageId)))).toEqual(
    Object.fromEntries(
      travelPage.entries.map(({ targetText }, index) => [
        targetText,
        index < 6 ? 'Green Line 3 · Unit 2' : 'Green Line 3 · Unit 3',
      ]),
    ),
  );
});
