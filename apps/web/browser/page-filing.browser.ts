import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { test } from './journey';
import {
  bookPicker,
  chosen,
  filing,
  importedEntries,
  ledgerRows,
  openMemoryPage,
  readWord,
  textbookCourse,
  travelPage,
  unitPicker,
  writeReadPage,
} from './page-readings';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const unitTwo = /^Unit 2 /u;
const unitThree = /^Unit 3 /u;
// The new book holds the page in the unit its heading names.
const newBookUnit = /^Green Line 4 · .*Unit +2$/u;

const fitsTheScreenWidth = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth ===
      document.documentElement.clientWidth,
  );

// On a narrow phone the filing pickers and a unit change stay usable
// without scrolling sideways.
const fileOnANarrowPhone = async (page: Page, pageId: string) => {
  const desktopViewport = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(`/pages/${pageId}/verify`);
  await bookPicker(page).scrollIntoViewIfNeeded();
  await expect(bookPicker(page)).toBeInViewport();
  await unitPicker(page).scrollIntoViewIfNeeded();
  await expect(unitPicker(page)).toBeInViewport();
  expect(await fitsTheScreenWidth(page)).toBe(true);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  const split = page.getByRole('button', {
    name: 'Andere Einheit ab Eintrag 2',
  });
  await split.scrollIntoViewIfNeeded();
  await expect(split).toBeInViewport();
  await split.click();
  const laterUnit = unitPicker(page, 'Einheit ab Eintrag 2');
  await expect(laterUnit).toBeInViewport();
  await laterUnit.selectOption('new');
  const unitName = page.getByLabel('Name der Einheit');
  await unitName.scrollIntoViewIfNeeded();
  await expect(unitName).toBeInViewport();
  expect(await fitsTheScreenWidth(page)).toBe(true);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  if (desktopViewport !== null) {
    await page.setViewportSize(desktopViewport);
  }
};

// A removed entry leaves a line in its place to undo from, and the status
// line announces the removal. The next entry and the cursor move up.
const removeAndRestore = async (page: Page) => {
  const rows = ledgerRows(page);
  await page.getByRole('button', { name: 'Eintrag 2 entfernen' }).click();
  await expect(rows).toHaveCount(11);
  const removedLine = page
    .getByRole('listitem')
    .filter({ hasText: '„luggage“ entfernt.' });
  await expect(removedLine).toBeVisible();
  await expect(
    page.getByRole('status').getByText('„luggage“ entfernt.'),
  ).toBeAttached();
  await expect(
    page.getByRole('button', { name: 'Eintrag 2 entfernen' }),
  ).toBeFocused();
  await expect(rows.nth(1).getByLabel('Englisch')).toHaveValue('to set off');
  await expect(
    page.getByRole('button', { name: '11 Einträge importieren' }),
  ).toBeEnabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  await removedLine.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(rows).toHaveCount(12);
  const restored = rows.nth(1).getByLabel('Englisch');
  await expect(restored).toHaveValue('luggage');
  await expect(restored).toBeFocused();
  await expect(removedLine).toHaveCount(0);

  // Adding a replacement ends undo: restoring a removed final unit boundary
  // would silently move the replacement into that unit.
  await page
    .getByRole('button', { name: 'Andere Einheit ab Eintrag 12' })
    .click();
  await expect(chosen(unitPicker(page, 'Einheit ab Eintrag 12'))).toHaveText(
    unitThree,
  );
  await page.getByRole('button', { name: 'Eintrag 12 entfernen' }).click();
  await expect(page.getByRole('button', { name: 'Rückgängig' })).toBeVisible();
  await page.getByRole('button', { name: 'Eintrag hinzufügen' }).click();
  await expect(rows).toHaveCount(12);
  const replacement = rows.last();
  await expect(replacement.getByLabel('Englisch')).toBeFocused();
  await expect(page.getByRole('button', { name: 'Rückgängig' })).toHaveCount(0);
  await expect(
    page
      .getByRole('list', { name: 'Unit 2: Einträge 1–12' })
      .locator('li[data-row-id]'),
  ).toHaveCount(12);
};

test('entries are removed and restored, and the page goes into a new book', async ({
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
  await fileOnANarrowPhone(page, pageId);

  // Another book files the page into that book's matching unit, and its
  // units replace the unit changes made for the first book.
  await bookPicker(page).selectOption({ label: 'Green Line 2' });
  await expect(chosen(unitPicker(page))).toHaveText(unitTwo);
  // Its one unit, "Neue Einheit" and "Keine Einheit".
  await expect(unitPicker(page).locator('option')).toHaveCount(3);
  await expect(unitPicker(page, 'Einheit ab Eintrag 2')).toHaveCount(0);
  await expect(
    page.getByRole('list', { name: 'Unit 2: Einträge 1–12' }),
  ).toBeVisible();
  await bookPicker(page).selectOption({ label: 'Green Line 3' });

  await removeAndRestore(page);

  // A word the page lists twice is flagged on its second line.
  const replacement = ledgerRows(page).last();
  await replacement.getByLabel('Englisch').fill('journey');
  await replacement
    .getByLabel('Beispielsatz', { exact: true })
    .fill('The journey takes three hours.');
  await expect(replacement.getByText('Schon auf dieser Seite')).toBeVisible();
  await replacement.getByLabel('Englisch').fill('souvenir');
  await replacement.getByLabel('Deutsch', { exact: true }).fill('Andenken');
  await replacement
    .getByLabel('Beispielsatz', { exact: true })
    .fill('I bought a small souvenir at the museum.');

  // A new unit needs a name before the page can be imported.
  await unitPicker(page).selectOption('new');
  const unitName = page.getByLabel('Name der Einheit');
  const submit = page.getByRole('button', { name: '12 Einträge importieren' });
  await expect(unitName).toHaveAttribute('required', '');
  await expect(submit).toBeDisabled();
  await unitName.fill('Unit 4');
  await expect(submit).toBeEnabled();
  await expect(
    page.getByRole('list', { name: 'Unit 4 (neu): Einträge 1–12' }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  // So does a new book. It has no units yet, so the page's heading names
  // a new one.
  await bookPicker(page).selectOption('new');
  const bookName = page.getByLabel('Name des Buchs');
  await expect(bookName).toHaveAttribute('required', '');
  await expect(submit).toBeDisabled();
  await expect(unitPicker(page)).toHaveValue('new');
  await bookName.fill('Green Line 4');
  await expect(submit).toBeEnabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  await submit.click();
  await expect(page).toHaveURL('/');
  const filed = filing(await database(importedEntries(pageId)));
  expect(new Set(Object.keys(filed))).toEqual(
    new Set(travelPage.entries.map(({ targetText }) => targetText)),
  );
  for (const place of Object.values(filed)) {
    expect(place).toMatch(newBookUnit);
  }
});

test('a page naming no unit goes straight into a new book, also as a course’s first page', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({
    courses: [
      textbookCourse(),
      {
        kind: 'language',
        name: 'Französisch',
        targetLanguage: 'fr',
        practisesRelatedWords: false,
        books: [],
      },
    ],
  });

  // In a course with books, a new book starts without units, and a page
  // without a heading needs none.
  const hobbitPageId = await openMemoryPage(page, database, member.userId);
  await bookPicker(page).selectOption('new');
  await page.getByLabel('Name des Buchs').fill('The Hobbit');
  await expect(unitPicker(page)).toHaveValue('none');
  await expect(page.getByLabel('Name der Einheit')).toHaveCount(0);
  await page.getByRole('button', { name: '1 Eintrag importieren' }).click();
  await expect(page).toHaveURL('/');
  expect(filing(await database(importedEntries(hobbitPageId)))).toEqual({
    memory: 'The Hobbit',
  });

  // A course's first page asks only for the book's name.
  const firstPageId = await database(
    writeReadPage({
      ownerId: member.userId,
      courseName: 'Französisch',
      reading: {
        entries: [
          readWord('le souvenir', 'die Erinnerung'),
          readWord('le phare', 'der Leuchtturm'),
        ],
      },
    }),
  );
  await page.goto(`/pages/${firstPageId}/verify`);
  await expect(bookPicker(page)).toHaveCount(0);
  await page.getByLabel('Name des Buchs').fill('Le Petit Prince');
  await expect(unitPicker(page)).toHaveValue('none');
  await expect(page.getByLabel('Name der Einheit')).toHaveCount(0);
  const submit = page.getByRole('button', { name: '2 Einträge importieren' });
  await expect(submit).toBeEnabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await submit.click();
  await expect(page).toHaveURL('/');
  expect(filing(await database(importedEntries(firstPageId)))).toEqual({
    'le souvenir': 'Le Petit Prince',
    'le phare': 'Le Petit Prince',
  });
});
