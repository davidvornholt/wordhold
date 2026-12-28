import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { failOnPageErrors } from '@davidvornholt/browser-testing/page-errors';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { expectControlEdgesAtThreeToOne } from './contrast';
import {
  earlierBook,
  emptyUnit,
  follow,
  holidays,
  learnedOneWayOnly,
  novel,
  openCourse,
  sport,
} from './course-library';
import { test } from './journey';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const coursePracticePattern = /Karten? üben$/u;
const holidaysHandlePattern = /Unit 3 – Holidays ziehen/u;
const sportHandlePattern = /Unit 4 – Sport ziehen/u;
const firstOfFourPattern = /Position 1 von 4/u;
const secondOfThreePattern = /Position 2 von 3/u;
const airport = 'Unit 6 – At the airport';

const unitStatus = (page: Page) =>
  page.getByLabel('Status der Einheiten in Green Line 3');
const holidaysHandle = (page: Page) =>
  page.getByRole('button', { name: holidaysHandlePattern });
const unitLinks = (page: Page) => page.getByRole('listitem').getByRole('link');

// With nothing ready, the course leads to the next words to learn: the one
// direction of Unit 3 still open.
const theCourseLeadsToTheNextWords = async (page: Page) => {
  await expect(
    page.getByRole('link', { name: coursePracticePattern }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: 'Seite fotografieren' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Einstellungen' })).toBeVisible();
  await expect(
    page.getByRole('link', { exact: true, name: '2 Vokabeln kennenlernen' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('link', {
      name: '2 Vokabeln kennenlernen · Englisch → Deutsch',
    }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

// A new book needs a name of its own and opens its own page.
const aNewBookOpensItsPage = async (page: Page) => {
  const newBook = page.getByRole('button', { name: 'Neues Buch' });
  await expect(newBook).toHaveAttribute('aria-haspopup', 'dialog');
  await newBook.click();
  const dialog = page.getByRole('dialog', { name: 'Neues Buch' });
  const name = dialog.getByLabel('Name des Buchs');
  await expect(name).toBeFocused();
  await name.fill(earlierBook.name);
  await dialog.getByRole('button', { name: 'Buch anlegen' }).click();
  await expect(dialog.getByRole('alert')).toHaveText(
    'Das Buch "Green Line 2" gibt es bereits.',
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await name.fill('Harry Potter');
  await dialog.getByRole('button', { name: 'Buch anlegen' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Harry Potter' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Vokabel eintragen' }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await follow(page, 'Englisch');
};

// A unit moves down from the keyboard, and a new unit needs a name the
// book does not have yet. The order is stored, not only shown.
const unitsAreOrderedFromTheKeyboardAndAdded = async (page: Page) => {
  await follow(page, 'Green Line 3');
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  const handle = holidaysHandle(page);
  await handle.focus();
  await handle.press('Space');
  const announcement = page
    .locator('[aria-live="assertive"]')
    .filter({ hasText: holidays.name });
  await expect(announcement).toContainText('Position 1');
  // The keyboard sensor listens for arrow keys only from a timeout set when
  // the drag starts, and a key sent sooner scrolls the page instead. A
  // timeout set now runs after that one.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)));
  await handle.press('ArrowDown');
  await expect(announcement).toContainText('Position 2');
  await handle.press('Space');
  await expect(unitStatus(page)).toHaveText('Reihenfolge gespeichert.');
  await expect(handle).toHaveAccessibleName(secondOfThreePattern);

  const newUnit = page.getByRole('button', { name: 'Neue Einheit' });
  await newUnit.click();
  const dialog = page.getByRole('dialog', {
    name: 'Neue Einheit in Green Line 3',
  });
  const name = dialog.getByLabel('Name der Einheit');
  await expect(name).toBeFocused();
  await name.fill(holidays.name);
  await dialog.getByRole('button', { name: 'Einheit hinzufügen' }).click();
  await expect(dialog.getByRole('alert')).toHaveText(
    `Die Einheit "${holidays.name}" gibt es in diesem Buch bereits.`,
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await name.fill(airport);
  await dialog.getByRole('button', { name: 'Einheit hinzufügen' }).click();
  await expect(dialog).toBeHidden();
  await expect(newUnit).toBeFocused();
  await expect(unitStatus(page)).toHaveText(`${airport} hinzugefügt.`);
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  const done = page.getByRole('button', { name: 'Fertig' });
  await expect(done).toHaveAttribute('aria-expanded', 'true');
  await done.click();
  const order = [sport.name, holidays.name, emptyUnit.name, airport];
  await expect(unitLinks(page)).toHaveText(order);
  await page.reload();
  await expect(unitLinks(page)).toHaveText(order);
};

// A unit is dragged onto another with the mouse.
const aUnitIsDraggedWithTheMouse = async (page: Page) => {
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  const source = await holidaysHandle(page).boundingBox();
  const target = await page
    .getByRole('button', { name: sportHandlePattern })
    .boundingBox();
  if (source === null || target === null) {
    throw new Error('The drag handles are not laid out.');
  }
  await page.mouse.move(
    source.x + source.width / 2,
    source.y + source.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    target.x + target.width / 2,
    target.y + target.height / 2,
    { steps: 10 },
  );
  await page.mouse.up();
  await expect(unitStatus(page)).toHaveText('Reihenfolge gespeichert.');
  await expect(holidaysHandle(page)).toHaveAccessibleName(firstOfFourPattern);
};

// The book is renamed on its own page; Escape keeps the old name, and a
// name another book has is refused.
const theBookIsRenamed = async (page: Page) => {
  const rename = page.getByRole('button', { name: 'Buch umbenennen' });
  const dialog = page.getByRole('dialog', { name: 'Buch umbenennen' });
  const name = dialog.getByLabel('Buchname');
  await rename.click();
  await expect(name).toBeFocused();
  await name.fill('Green Line 4');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(rename).toBeFocused();
  await rename.click();
  await expect(name).toHaveValue('Green Line 3');
  await name.fill(earlierBook.name);
  await dialog.getByRole('button', { name: 'Umbenennen' }).click();
  await expect(dialog.getByRole('alert')).toHaveText(
    'Das Buch "Green Line 2" gibt es bereits.',
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await name.fill('Green Line 3 (Workbook)');
  await dialog.getByRole('button', { name: 'Umbenennen' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel('Status beim Umbenennen des Buchs')).toHaveText(
    'Umbenannt in Green Line 3 (Workbook).',
  );
  await expect(
    page.getByRole('heading', { level: 1, name: 'Green Line 3 (Workbook)' }),
  ).toBeVisible();
  await follow(page, 'Englisch');
};

// A book without units offers them while editing, and keeps its words.
const aNovelTakesUnitsWhileEditing = async (page: Page) => {
  await follow(page, novel.name);
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await expect(page.getByText('Einheiten sind optional.')).toBeVisible();
  const units = page.getByRole('list', { name: 'Einheiten in The Hobbit' });
  await expect(units).toHaveCount(0);
  await expect(page.getByLabel('the burglar auswählen')).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Neue Einheit' }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Neue Einheit in The Hobbit',
  });
  await dialog.getByLabel('Name der Einheit').fill('Chapter 1');
  await dialog.getByRole('button', { name: 'Einheit hinzufügen' }).click();
  await expect(units).toContainText('Chapter 1');
  await page.getByRole('button', { name: 'Fertig' }).click();
  await expect(page.getByLabel('the burglar auswählen')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Einheiten' })).toBeVisible();
};

// A language without books explains how it starts, and a course whose only
// unit is empty leads into photographing a page.
const aLanguageStartsWithABook = async (page: Page) => {
  await page.goto('/');
  await openCourse(page, 'Französisch');
  await expect(
    page.getByText('Für diese Sprache gibt es noch keine Bücher.', {
      exact: false,
    }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Neues Buch' }).click();
  await page.getByLabel('Name des Buchs').fill('Découvertes 1');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByRole('button', { name: 'Neue Einheit' }).click();
  await page.getByLabel('Name der Einheit').fill('Unité 1');
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('list', { name: 'Einheiten in Découvertes 1' }),
  ).toContainText('Unité 1');
  await follow(page, 'Französisch');
  await expect(
    page.getByRole('link', { name: 'Seite fotografieren' }),
  ).toBeVisible();
  await expect(page.getByText('Für jetzt geschafft')).toHaveCount(0);
  await expect(page.getByText('Noch keine Vokabeln')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

test('books and units are created, renamed and put in order', async ({
  page,
  signUp,
  database,
}) => {
  const { userId } = await signUp({
    courses: [
      {
        kind: 'language',
        name: 'Englisch',
        targetLanguage: 'en',
        practisesRelatedWords: false,
        books: [
          earlierBook,
          {
            name: 'Green Line 3',
            units: [holidays, sport, emptyUnit],
            words: [],
          },
          novel,
        ],
      },
      {
        kind: 'language',
        name: 'Französisch',
        targetLanguage: 'fr',
        practisesRelatedWords: false,
        books: [],
      },
    ],
  });
  await database(learnedOneWayOnly(userId, ['the beach', 'the suitcase']));
  await openCourse(page, 'Englisch');

  await theCourseLeadsToTheNextWords(page);
  await aNewBookOpensItsPage(page);
  await unitsAreOrderedFromTheKeyboardAndAdded(page);
  await aUnitIsDraggedWithTheMouse(page);
  await theBookIsRenamed(page);
  await aNovelTakesUnitsWhileEditing(page);
  await aLanguageStartsWithABook(page);
  await expect(failOnPageErrors(page)).resolves.toBeUndefined();
});
