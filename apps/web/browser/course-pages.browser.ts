import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { failOnPageErrors } from '@davidvornholt/browser-testing/page-errors';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { word } from '../src/features/sample-data/content/sample-models';
import { expectControlEdgesAtThreeToOne } from './contrast';
import {
  dueOneWay,
  earlierBook,
  emptyUnit,
  follow,
  holidays,
  learnedOneWayOnly,
  novel,
  openCourse,
  sport,
  targetField,
  typeWord,
} from './course-library';
import { test } from './journey';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const unitActionPattern = /kennenlernen$|üben$/u;
// The recommended step names its direction; inline steps do not.
const recommendedPattern = / · (?:Deutsch|Englisch) → /u;
const reverseDirectionPattern = /Englisch → Deutsch/u;
const forwardDirectionPattern = /Deutsch → Englisch/u;
const mixedDirectionPattern = /Gemischt/u;

const books = (page: Page) => page.getByRole('region', { name: 'Bücher' });
const bookRow = (page: Page, name: string) =>
  books(page).getByRole('listitem').filter({ hasText: name });
const directionPath = (page: Page, name: string) =>
  page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name }) });
const forwardPath = (page: Page) => directionPath(page, 'Deutsch → Englisch');
const reversePath = (page: Page) => directionPath(page, 'Englisch → Deutsch');

// The course leads with practice and lists its books; their units live on
// the books' own pages. Practice offers only the direction with cards.
const theCourseLeadsWithPractice = async (page: Page) => {
  await expect(
    page.getByText('13 Vokabeln · 6 noch kennenlernen'),
  ).toBeVisible();
  const practice = page.getByRole('link', { name: '1 Karte üben' });
  await expect(practice).toBeVisible();
  await expect(bookRow(page, 'Green Line 3')).toContainText(
    '4 Einheiten · 9 Vokabeln · 5 noch kennenlernen',
  );
  await expect(bookRow(page, 'The Hobbit')).toContainText(
    '2 Vokabeln · 1 noch kennenlernen',
  );
  await expect(page.getByRole('link', { name: holidays.name })).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  await practice.click();
  await expect(page.getByText('Nur eine Richtung hat Karten')).toBeVisible();
  await expect(
    page.getByRole('radio', { name: forwardDirectionPattern }),
  ).toBeEnabled();
  await expect(
    page.getByRole('radio', { name: reverseDirectionPattern }),
  ).toBeDisabled();
  await expect(
    page.getByRole('radio', { name: mixedDirectionPattern }),
  ).toBeDisabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.goBack();
};

// A textbook lists its units, an empty one without claiming it learned.
const theTextbookListsItsUnits = async (page: Page) => {
  await follow(page, 'Green Line 3');
  await expect(
    page.getByText('4 Einheiten · 9 Vokabeln · 5 noch kennenlernen'),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { exact: true, name: 'Vokabeln' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: 'Seite fotografieren' }),
  ).toBeVisible();
  const emptyRow = page
    .getByRole('listitem')
    .filter({ hasText: emptyUnit.name });
  await expect(emptyRow.getByText('Noch keine Vokabeln')).toBeVisible();
  await expect(emptyRow.getByText('alle kennengelernt')).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

// A partly learned unit leads with the one direction still to learn.
const aPartlyLearnedUnitLeadsWithItsOpenDirection = async (page: Page) => {
  await follow(page, holidays.name);
  await expect(
    forwardPath(page).getByText('4 von 4 kennengelernt'),
  ).toBeVisible();
  await expect(
    reversePath(page).getByText('2 von 4 kennengelernt'),
  ).toBeVisible();
  await expect(
    page.getByRole('link', {
      name: '2 Vokabeln kennenlernen · Englisch → Deutsch',
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('listitem').getByRole('link', {
      exact: true,
      name: '2 Vokabeln kennenlernen',
    }),
  ).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await follow(page, 'Green Line 3');
};

// An untouched unit offers both directions, neither ahead of the other, and
// its words can be met as a selection, but have no sentences to translate.
const anUntouchedUnitOffersBothDirections = async (page: Page) => {
  await follow(page, sport.name);
  await expect(
    page.getByText('Green Line 3 · 3 Vokabeln · 3 noch kennenlernen'),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: recommendedPattern }),
  ).toHaveCount(0);
  for (const path of [forwardPath(page), reversePath(page)]) {
    await expect(path.getByText('0 von 3 kennengelernt')).toBeVisible();
    await expect(
      path.getByRole('link', { exact: true, name: '3 Vokabeln kennenlernen' }),
    ).toBeVisible();
  }
  await page.getByRole('checkbox', { name: 'Alle auswählen' }).check();
  await expect(page.getByText('3 Vokabeln ausgewählt')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Auswahl kennenlernen' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Sätze übersetzen' }),
  ).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await follow(page, 'Green Line 3');
};

// An empty unit offers no work and leads into adding words.
const anEmptyUnitLeadsIntoAddingWords = async (page: Page) => {
  await follow(page, emptyUnit.name);
  await expect(page.getByText('Noch keine Vokabeln')).toBeVisible();
  await expect(page.getByText('alle kennengelernt')).toHaveCount(0);
  await expect(page.getByRole('link', { name: unitActionPattern })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole('heading', { name: 'Vokabeln hinzufügen' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Seite fotografieren' }),
  ).toBeVisible();
  await expect(page.getByLabel('Vokabel suchen')).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await follow(page, 'Green Line 3');
};

// A unit with a card due leads with practising that one direction.
const aDueUnitLeadsWithPractice = async (page: Page) => {
  await follow(page, 'Unit 6 – Travel');
  await expect(
    page.getByRole('link', { name: '1 Karte üben · Deutsch → Englisch' }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await follow(page, 'Green Line 3');
};

// A novel keeps its words in the book, without units, and takes new ones.
const aNovelKeepsItsWords = async (page: Page) => {
  await follow(page, 'Englisch');
  await follow(page, novel.name);
  await expect(
    page.getByText('2 Vokabeln · 1 noch kennenlernen'),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Einheiten' })).toHaveCount(0);
  await expect(
    page.getByRole('link', {
      name: '1 Vokabel kennenlernen · Englisch → Deutsch',
    }),
  ).toBeVisible();
  await expect(page.getByLabel('the burglar auswählen')).toBeVisible();
  await page.getByRole('button', { name: 'Vokabel eintragen' }).click();
  await typeWord(page, 'the wizard', 'der Zauberer');
  await expect(page.getByLabel('the wizard auswählen')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await page
    .getByRole('dialog', { name: 'Vokabeln eintragen' })
    .getByRole('button', { name: 'Schließen' })
    .click();
  await follow(page, 'Englisch');
};

// A word typed on the course page goes where the last word went, until the
// learner picks another place.
const aWordGoesWhereTheLastWent = async (page: Page) => {
  const opener = page.getByRole('button', { name: 'Vokabel eintragen' });
  await expect(opener).toHaveAttribute('aria-haspopup', 'dialog');
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Vokabeln eintragen' });
  const place = dialog.getByLabel('Eintragen in');
  await expect(place.locator('option:checked')).toHaveText(novel.name);
  await expect(targetField(page)).toBeFocused();
  await typeWord(page, 'the ring', 'der Ring');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await place.selectOption({ label: `Green Line 3 · ${holidays.name}` });
  await typeWord(page, 'the passport', 'der Reisepass');
  await expect(place.locator('option:checked')).toHaveText(
    `Green Line 3 · ${holidays.name}`,
  );
  await dialog.getByRole('button', { name: 'Schließen' }).click();
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  await expect(bookRow(page, novel.name)).toContainText('4 Vokabeln');
  await expect(bookRow(page, 'Green Line 3')).toContainText('10 Vokabeln');
};

test('a learner finds their way from the course through its books to each unit', async ({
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
            units: [
              holidays,
              sport,
              emptyUnit,
              {
                name: 'Unit 6 – Travel',
                words: [
                  word('the ticket', 'die Fahrkarte', 'known'),
                  word('the platform', 'der Bahnsteig', 'known'),
                ],
              },
            ],
            words: [],
          },
          novel,
        ],
      },
    ],
  });
  await database(
    learnedOneWayOnly(userId, ['the beach', 'the suitcase', 'the dragon']),
  );
  await database(dueOneWay(userId, 'the ticket'));
  await openCourse(page, 'Englisch');

  await theCourseLeadsWithPractice(page);
  await theTextbookListsItsUnits(page);
  await aPartlyLearnedUnitLeadsWithItsOpenDirection(page);
  await anUntouchedUnitOffersBothDirections(page);
  await anEmptyUnitLeadsIntoAddingWords(page);
  await aDueUnitLeadsWithPractice(page);
  await aNovelKeepsItsWords(page);
  await aWordGoesWhereTheLastWent(page);
  await expect(failOnPageErrors(page)).resolves.toBeUndefined();
});
