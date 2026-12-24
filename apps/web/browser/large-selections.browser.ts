import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { expect } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import {
  type SampleWord,
  word,
} from '../src/features/sample-data/content/sample-models';
import { routeServerFunction } from './course-library';
import { test } from './journey';
import { bookName, courseName, englishCourse } from './new-vocabulary';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const toNativePattern = /^Englisch → Deutsch/u;
const toTargetPattern = /^Deutsch → Englisch/u;
const cardStartPattern = /^2 Karten starten/u;
const mixedPattern = /^Gemischt/u;
const examPattern = /\/exams\/[^/?]+$/u;
// More words than the addresses that listed every entry ID could carry: at
// about 200 the server refused them as too large (#385).
const wordsPerUnit = 120;
const units = ['Unit A', 'Unit B'] as const;

const unmetWords = (unit: string): ReadonlyArray<SampleWord> =>
  Array.from({ length: wordsPerUnit }, (_, index) =>
    word(`${unit} word ${index + 1}`, `${unit} Wort ${index + 1}`, 'unmet'),
  );

// A test over every word of the course that asks only the given directions.
const addExam = (userId: string, directions: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const [exam] = yield* sql<{ readonly id: string }>`
      insert into exams (course_id, name, directions)
      select id, 'Großer Test', ${directions}::answer_direction[] from courses
      where owner_id = ${userId}
      returning id
    `;
    yield* sql`
      insert into exam_entries (exam_id, entry_id)
      select ${exam?.id ?? null}, e.id from entries e
      join courses c on c.id = e.course_id
      where c.owner_id = ${userId}
    `;
  });

const largeCourse = englishCourse(
  Object.fromEntries(units.map((unit) => [unit, unmetWords(unit)])),
);

test('a test of hundreds of words is learned from its page', async ({
  page,
  signUp,
  database,
}) => {
  const { userId } = await signUp({ courses: [largeCourse] });
  // It asks only English to German.
  await database(addExam(userId, '{to_native}'));

  // The test's words are learned only in the direction it asks.
  await page.getByRole('link', { exact: true, name: courseName }).click();
  await page.getByRole('link', { name: 'Großer Test' }).click();
  await expect(page).toHaveURL(examPattern);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Jetzt kennenlernen' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Test · Kennenlernen' }),
  ).toBeVisible();
  await expect(page.getByText(toNativePattern).first()).toBeVisible();
  await expect(page.getByText('Welche Richtung?')).toHaveCount(0);
  await expect(page.getByLabel('Schreib die Antwort')).toBeVisible();
  expect(page.url().length).toBeLessThan(500);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  // The address still opens the pass when it is loaded on its own.
  await page.reload();
  await expect(page.getByLabel('Schreib die Antwort')).toBeVisible();
});

// Both units picked in the word list are learned together, in either
// direction.
test('a selection of hundreds of words is learned from the word list', async ({
  page,
  signUp,
}) => {
  // Scanning a word list of 240 rows at two widths takes the CI runner about
  // half of a usual test's time on its own.
  test.slow();
  await signUp({ courses: [largeCourse] });
  await page.getByRole('link', { exact: true, name: courseName }).click();
  await page.getByRole('link', { exact: true, name: 'Vokabelliste' }).click();
  for (const unit of units) {
    await page.getByRole('checkbox', { name: `${bookName} · ${unit}` }).check();
  }
  await expect(
    page.getByText(`${wordsPerUnit * units.length} Vokabeln ausgewählt`),
  ).toBeVisible();
  // The words are saved before the study screen opens. When that fails,
  // the list stays as it was and says so.
  const learnSelection = page.getByRole('button', {
    name: 'Auswahl kennenlernen',
  });
  await routeServerFunction(page, 'saveStudySelection', (route) =>
    route.abort('connectionfailed'),
  );
  await learnSelection.click();
  await expect(page.getByRole('alert')).toHaveText(
    'Die Auswahl konnte nicht geöffnet werden.',
  );
  await expect(learnSelection).toBeFocused();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.unrouteAll();
  await learnSelection.click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Auswahl · Kennenlernen' }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expect(page.getByText('Welche Richtung?')).toBeVisible();
  expect(page.url().length).toBeLessThan(500);
});

// Synonyms and antonyms are asked once their word is learned, so a test of
// only those learns its words in a direction it doesn't ask, and says so.
test('a test of only synonyms and antonyms learns its words first', async ({
  page,
  signUp,
  database,
}) => {
  const { userId } = await signUp({
    courses: [
      englishCourse(
        {
          [units[0]]: [
            word('happy', 'glücklich', 'unmet', {
              related: { synonyms: ['glad'], antonyms: ['sad'] },
            }),
          ],
        },
        { practisesRelatedWords: true },
      ),
    ],
  });
  await database(addExam(userId, '{to_synonym,to_antonym}'));
  await page.getByRole('link', { exact: true, name: courseName }).click();
  await page.getByRole('link', { name: 'Großer Test' }).click();
  await page.getByRole('button', { name: 'Jetzt kennenlernen' }).click();
  await expect(
    page.getByText('Weil dieser Test keine Übersetzungsrichtung abfragt', {
      exact: false,
    }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.getByRole('radio', { name: toTargetPattern }).check();
  await page.getByRole('link', { name: '1 Vokabel kennenlernen' }).click();
  const field = page.getByLabel('Schreib die Antwort');
  await field.fill('happy');
  await field.press('Enter');
  // The word's synonym and antonym cards are learned with it. The other
  // translation direction isn't asked, so nothing is left to learn.
  await page.getByRole('link', { name: 'Jetzt üben' }).click();
  await expect(page.getByRole('radio')).toHaveCount(3);
  await page.getByRole('radio', { name: mixedPattern }).check();
  await expect(
    page.getByRole('link', { name: cardStartPattern }),
  ).toBeVisible();
  await expect(page.getByText('noch nicht kennengelernt')).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.getByRole('link', { name: 'Test', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Runde starten' }),
  ).toBeVisible();
});
