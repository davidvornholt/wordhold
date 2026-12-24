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
const examPattern = /\/exams\/[^/?]+$/u;
// More words than the addresses that listed every entry ID could carry: at
// about 200 the server refused them as too large (#385).
const wordsPerUnit = 120;
const units = ['Unit A', 'Unit B'] as const;

const unmetWords = (unit: string): ReadonlyArray<SampleWord> =>
  Array.from({ length: wordsPerUnit }, (_, index) =>
    word(`${unit} word ${index + 1}`, `${unit} Wort ${index + 1}`, 'unmet'),
  );

// A test over every word of the course that asks only English to German.
const addOneWayExam = (userId: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const [exam] = yield* sql<{ readonly id: string }>`
      insert into exams (course_id, name, directions)
      select id, 'Großer Test', '{to_native}' from courses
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

test('a test or a selection of hundreds of words is learned from its page', async ({
  page,
  signUp,
  database,
}) => {
  const { userId } = await signUp({
    courses: [
      englishCourse(
        Object.fromEntries(units.map((unit) => [unit, unmetWords(unit)])),
      ),
    ],
  });
  await database(addOneWayExam(userId));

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

  // Both units picked in the word list are learned together, in either
  // direction.
  await page.getByRole('link', { name: 'Test', exact: true }).click();
  await page.getByRole('link', { exact: true, name: courseName }).click();
  await page.getByRole('link', { exact: true, name: 'Vokabelliste' }).click();
  for (const unit of units) {
    await page.getByRole('checkbox', { name: `${bookName} · ${unit}` }).check();
  }
  await expect(
    page.getByText(`${wordsPerUnit * units.length} Vokabeln ausgewählt`),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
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
