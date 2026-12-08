import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { word } from '../src/features/sample-data/content/sample-models';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { test } from './journey';
import {
  filing,
  importedEntries,
  ledgerRows,
  pageStatus,
  readWord,
  textbookCourse,
  travelPage,
  writeReadPage,
} from './page-readings';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const exceptionCheckbox = /Als Ausnahme importieren/u;

// "journey" is stored exactly as the travel page prints it, with the same
// example, in this book. "Luggage!" only matches "luggage" once punctuation
// is stripped, and differs in casing and example, so it may be imported as
// an exception. It sits in the earlier book: duplicates are checked across
// the whole course.
const courseWithTravelWords = textbookCourse({
  greenLine2: [
    word('Luggage!', 'Gepäck', 'met', {
      example: { target: 'Pack your luggage.', native: 'Pack dein Gepäck.' },
    }),
  ],
  greenLine3: [
    word('journey', 'Reise', 'met', {
      example: {
        target: 'The journey takes three hours.',
        native: 'Die Reise dauert drei Stunden.',
      },
    }),
  ],
});

// A page photographed again: every word on it is stored already.
const pageReadBefore = {
  unitName: 'Unit 2',
  entries: [
    readWord('the garden', 'der Garten'),
    readWord('the harbour', 'der Hafen'),
    readWord('the beach', 'der Strand'),
  ],
};

// A variant is imported only once its exception is confirmed, and a changed
// example turns an exact duplicate into a possible exception. Returns the
// last checkbox confirmed.
const confirmExceptions = async (page: Page, pageId: string) => {
  const journeyRow = ledgerRows(page).first();
  const luggageRow = ledgerRows(page).nth(1);
  // Enter on the checkbox neither confirms it nor imports the page.
  const luggageException = luggageRow.getByRole('checkbox', {
    name: exceptionCheckbox,
  });
  await luggageException.focus();
  await luggageException.press('Enter');
  await expect(page).toHaveURL(`/pages/${pageId}/verify`);
  await expect(luggageException).toBeFocused();
  await expect(luggageException).not.toBeChecked();
  await luggageException.press('Space');
  await expect(luggageException).toBeChecked();
  await expect(
    page.getByRole('button', { name: '11 Einträge importieren' }),
  ).toBeEnabled();
  await expect(
    page.getByText('1 Duplikat wird nicht importiert.'),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  // Editing the word again voids the confirmation.
  await luggageRow.getByLabel('Englisch').fill('luggage!');
  await expect(luggageException).not.toBeChecked();
  await expect(
    page.getByRole('button', { name: '10 Einträge importieren' }),
  ).toBeEnabled();
  await luggageException.check();

  await expect(
    journeyRow.getByRole('checkbox', { name: exceptionCheckbox }),
  ).toHaveCount(0);
  await journeyRow
    .getByLabel('Beispielsatz', { exact: true })
    .fill('A long journey home.');
  const journeyException = journeyRow.getByRole('checkbox', {
    name: exceptionCheckbox,
  });
  await journeyException.check();
  await expect(
    page.getByRole('button', { name: '12 Einträge importieren' }),
  ).toBeEnabled();
  return journeyException;
};

test('stored words are skipped unless confirmed as exceptions, and a page of only duplicates completes', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({ courses: [courseWithTravelWords] });
  const travelPageId = await database(
    writeReadPage({
      ownerId: member.userId,
      courseName: 'Englisch',
      reading: travelPage,
    }),
  );
  const repeatedPageId = await database(
    writeReadPage({
      ownerId: member.userId,
      courseName: 'Englisch',
      reading: pageReadBefore,
    }),
  );

  // Both stored words are flagged with where they are. The exact duplicate
  // is skipped by default.
  await page.goto(`/pages/${travelPageId}/verify`);
  await expect(page.getByText('Schon in Green Line 3 · Unit 2.')).toBeVisible();
  await expect(page.getByText('Schon in Green Line 2 · Unit 2.')).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: '2 schon vorhanden – zum nächsten springen',
    }),
  ).toBeVisible();
  await expect(
    ledgerRows(page).first().getByText('Wird nicht erneut importiert'),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: '10 Einträge importieren' }),
  ).toBeEnabled();
  await expect(
    page.getByText('2 Duplikate werden nicht importiert.'),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  const lastConfirmed = await confirmExceptions(page, travelPageId);
  // Ctrl+Enter imports from the checkbox.
  await lastConfirmed.press('Control+Enter');
  await expect(page).toHaveURL('/');
  const filed = filing(await database(importedEntries(travelPageId)));
  expect(filed['luggage!']).toBe('Green Line 3 · Unit 2');
  expect(filed.journey).toBe('Green Line 3 · Unit 2');
  expect(Object.keys(filed)).toHaveLength(12);

  // A page holding only exact duplicates imports nothing, but completes.
  await page.goto(`/pages/${repeatedPageId}/verify`);
  await expect(
    page.getByText('3 Duplikate werden nicht importiert.'),
  ).toBeVisible();
  const complete = page.getByRole('button', { name: 'Seite abschließen' });
  await expect(complete).toBeEnabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  // On a Mac the shortcut is Cmd+Enter.
  await ledgerRows(page).first().getByLabel('Englisch').press('Meta+Enter');
  await expect(page).toHaveURL('/');
  expect(await database(pageStatus(repeatedPageId))).toBe('verified');
  expect(await database(importedEntries(repeatedPageId))).toEqual([]);
});
