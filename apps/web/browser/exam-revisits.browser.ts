import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { failOnPageErrors } from '@davidvornholt/browser-testing/page-errors';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import { holidays } from './course-library';
import { test } from './journey';
import { askedWord } from './practice-sittings';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const englishFor = new Map([
  ['die Erinnerung', 'memory'],
  ['der Strand', 'the beach'],
  ['der Koffer', 'the suitcase'],
  ['die Ferien', 'the holiday'],
]);
const missedWords = ['the suitcase', 'the holiday'];
// The link also names how far the round is.
const continueRound = /^Runde fortsetzen/u;

// The address of a test over the holiday words, asked from German to English, with one
// finished round in which the suitcase and the holiday were wrong.
const writeTestWithFinishedRound = (userId: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const [exam] = yield* sql<{
      readonly id: string;
      readonly courseId: string;
    }>`
      insert into exams (course_id, name, directions)
      select id, 'Vokabeltest', '{to_target}' from courses
      where owner_id = ${userId}
      returning id, course_id as "courseId"
    `;
    const examId = exam?.id ?? '';
    yield* sql`
      insert into exam_entries (exam_id, entry_id)
      select ${examId}, e.id from entries e
      join courses c on c.id = e.course_id
      where c.owner_id = ${userId}
    `;
    const [round] = yield* sql<{ readonly id: string }>`
      insert into exam_rounds (exam_id, started_at)
      values (${examId}, now() - interval '2 hours')
      returning id
    `;
    const roundId = round?.id ?? '';
    yield* sql`
      insert into exam_round_cards (round_id, card_id)
      select ${roundId}, c.id from cards c
      join exam_entries xe on xe.entry_id = c.entry_id
      where xe.exam_id = ${examId} and c.direction = 'to_target'
    `;
    yield* sql`
      insert into reviews (card_id, reviewed_at, rating, answer_text,
        exam_round_id)
      select c.id, now() - interval '119 minutes',
        case when e.target_text in ${sql.in(missedWords)} then 1 else 3 end,
        '', ${roundId}
      from exam_round_cards xc
      join cards c on c.id = xc.card_id
      join entries e on e.id = c.entry_id
      where xc.round_id = ${roundId}
    `;
    return `/courses/${exam?.courseId ?? ''}/exams/${examId}`;
  });

const answerRight = async (page: Page) => {
  const prompt = (await askedWord(page)).trim();
  const answer = englishFor.get(prompt);
  expect(answer, `the card asks „${prompt}“`).toBeDefined();
  await page.getByLabel('Deine Antwort').fill(answer ?? '');
  await page.getByRole('button', { name: 'Prüfen' }).click();
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  await expect(page.getByText('wurde bereits beantwortet')).toHaveCount(0);
  return prompt;
};

const backToTest = async (page: Page, link: string, name: string) => {
  await page.getByRole('link', { exact: true, name: link }).click();
  await expect(
    page.getByRole('heading', { exact: true, level: 1, name }),
  ).toBeVisible();
};

// Opening the form again right after saving it shows what was saved, so
// saving it once more keeps the change.
const theEditFormShowsTheLastSave = async (page: Page) => {
  await page.getByRole('link', { name: 'Test bearbeiten' }).click();
  const name = page.getByRole('textbox', { name: 'Name' });
  await expect(name).toHaveValue('Vokabeltest');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await name.fill('Neuer Name');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(
    page.getByRole('heading', {
      exact: true,
      level: 1,
      name: 'Neuer Name',
    }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Test bearbeiten' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Neuer Name bearbeiten' }),
  ).toBeVisible();
  await expect(name).toHaveValue('Neuer Name');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(
    page.getByRole('heading', {
      exact: true,
      level: 1,
      name: 'Neuer Name',
    }),
  ).toBeVisible();
};

// Practising the same mistakes a second time asks the cards as they are
// after the first try, so the answers count.
const theMistakesStartFromTheLastTry = async (page: Page) => {
  const practiseMistakes = page.getByRole('button', {
    name: 'Diese Fehler üben',
  });
  await practiseMistakes.click();
  await expect(page.getByLabel('Deine Antwort')).toBeVisible();
  await page.getByRole('button', { name: 'Weiß ich nicht' }).click();
  await expect(page.getByText('Nicht gewusst')).toBeVisible();
  await backToTest(page, 'Test', 'Neuer Name');
  await practiseMistakes.click();
  await answerRight(page);
  await backToTest(page, 'Test', 'Neuer Name');
};

// A round continued right after leaving it goes on with the cards that are
// still open.
const theRoundGoesOnWhereItWasLeft = async (page: Page) => {
  await page.getByRole('button', { name: 'Runde starten' }).click();
  const first = await answerRight(page);
  await backToTest(page, 'Neuer Name', 'Neuer Name');
  await page.getByRole('link', { name: continueRound }).click();
  expect(await answerRight(page)).not.toBe(first);
};

test('a test edited, practised or continued again at once starts from what changed', async ({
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
        books: [{ name: 'Green Line 3', units: [holidays], words: [] }],
      },
    ],
  });
  await page.goto(await database(writeTestWithFinishedRound(userId)));
  await expect(
    page.getByRole('heading', {
      exact: true,
      level: 1,
      name: 'Vokabeltest',
    }),
  ).toBeVisible();

  await theEditFormShowsTheLastSave(page);
  await theMistakesStartFromTheLastTry(page);
  await theRoundGoesOnWhereItWasLeft(page);
  await expect(failOnPageErrors(page)).resolves.toBeUndefined();
});
