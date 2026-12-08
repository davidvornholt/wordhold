import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import {
  type SampleCourse,
  word,
} from '../src/features/sample-data/content/sample-models';
import { modelAnswers } from './fake-providers/script';
import { test } from './journey';
import { entryOf, inOtherWords, judgeVerdict } from './practice-sittings';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// What the key reads out after a right answer in other words: the verdict
// first, then the book's word.
const verdictThenBookWord = /Richtig.*Im Buch: acordarse de algo/u;
const toSpanish = /Deutsch → Spanisch/u;
const synonyms = /Synonyme/u;

const answerWith = async (page: Page, text: string) => {
  const answer = page.getByLabel('Deine Antwort');
  await answer.fill(text);
  await answer.press('Enter');
};

// The notice must leave the book's word for the next try to find.
const expectNoSolution = async (page: Page) => {
  expect(await page.content()).not.toContain('enfocarse');
  await expect(page.getByText('Erwartet')).toHaveCount(0);
  await expect(page.getByText('Vertippt?')).toHaveCount(0);
};

// A test of the course that asks for one word.
const writeExam = (userId: string, target: string) =>
  Effect.gen(function* () {
    const { entryId, courseId } = yield* entryOf(userId, target);
    const sql = yield* Database;
    const [exam] = yield* sql<{ readonly id: string }>`
      insert into exams (course_id, name, directions)
      values (${courseId}, 'Vokabeltest U4', '{to_target}')
      returning id`;
    if (exam === undefined) {
      return yield* Effect.die('The test was not written.');
    }
    yield* sql`insert into exam_entries (exam_id, entry_id)
      values (${exam.id}, ${entryId})`;
    return { courseId, examId: exam.id };
  });

// A Spanish course whose book teaches two words in one unit and, in the
// next, a word that translates the first of them as well.
const spanishCourse: SampleCourse = {
  kind: 'language',
  name: 'Spanisch',
  targetLanguage: 'es',
  practisesRelatedWords: false,
  books: [
    {
      name: '¡Vamos! ¡Adelante! 3',
      units: [
        {
          name: 'U4 Mi futuro',
          words: [
            word('enfocarse en algo', 'sich auf etwas konzentrieren', 'due'),
            word('acordarse de algo', 'sich an etwas erinnern', 'due'),
          ],
        },
        {
          name: 'U5 Y después del instituto, ¿qué? / ¡Acércate!',
          words: [
            word(
              'concentrarse en algo',
              'sich auf etwas konzentrieren',
              'known',
            ),
          ],
        },
      ],
      words: [],
    },
  ],
};

test('a translation in other words gets another try in practice for a test and counts as right elsewhere', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({ courses: [spanishCourse] });
  const { courseId, examId } = await database(
    writeExam(member.userId, 'enfocarse en algo'),
  );
  // Each answer translates its card in other words than the book's. The
  // first script also matches 'concentrarse en algo'.
  await modelAnswers('centrarse en algo', inOtherWords);
  await modelAnswers('recordar algo', inOtherWords);

  await page.goto(`/courses/${courseId}/exams/${examId}`);
  await page.getByRole('button', { name: 'Runde starten' }).click();
  const answer = page.getByLabel('Deine Antwort');
  await expect(answer).toBeFocused();
  const notice = page
    .getByRole('status')
    .filter({ hasText: 'Auch richtig, aber hier ist ein anderes Wort' });

  await answerWith(page, 'centrarse en algo');
  await expect(notice).toContainText(
    'Auch richtig, aber hier ist ein anderes Wort aus dem Buch gesucht.',
  );
  await expect(notice).toContainText('Deine Antwort: centrarse en algo');
  await expect(answer).toHaveValue('');
  await expect(answer).toBeFocused();
  await expect(
    page.getByRole('button', { name: 'Weiß ich nicht' }),
  ).toBeVisible();
  await expectNoSolution(page);
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  // A word the course teaches elsewhere is named with its unit.
  await answerWith(page, 'concentrarse en algo');
  await expect(notice).toContainText(
    'Auch richtig, aber hier ist ein anderes Wort gesucht.',
  );
  await expect(notice).toContainText(
    '‚concentrarse en algo‘ steht in U5 Y después del instituto, ¿qué? / ¡Acércate!',
  );
  await expect(
    notice.getByText('concentrarse en algo', { exact: true }).first(),
  ).toHaveAttribute('lang', 'es');
  await expect(notice).toContainText('Deine Antwort: concentrarse en algo');
  await expect(answer).toHaveValue('');
  await expect(answer).toBeFocused();
  await expectNoSolution(page);
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  // The next try is graded as a first answer would be.
  await answerWith(page, 'enfocarse en algo');
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  await expect(notice).toHaveCount(0);

  // Scheduled practice counts such an answer as right, with the book's word
  // beside it, marked as Spanish.
  await page.goto('/');
  await page.getByRole('link', { name: '3 Karten üben' }).click();
  await page.getByRole('radio', { name: toSpanish }).check();
  await page.getByRole('link', { name: '1 Karte starten' }).click();
  await answerWith(page, 'recordar algo');
  await expect(
    page.getByRole('status').getByText('Richtig', { exact: true }),
  ).toBeVisible();
  const notes = page.getByRole('status').filter({ hasText: 'Im Buch' });
  await expect(notes).toContainText('Im Buch: acordarse de algo');
  await expect(
    page.getByRole('button', { exact: true, name: 'Weiter' }),
  ).toHaveAccessibleDescription(verdictThenBookWord);
  await expect(
    notes.locator('[lang="es"]').filter({ hasText: 'acordarse de algo' }),
  ).toBeVisible();
  await expect(page.getByText('Erwartet')).toHaveCount(0);
  await expect(page.getByText('Vertippt?')).toHaveCount(0);
  await expect(page.getByText('Gesucht ist')).toHaveCount(0);
  await expect(page.getByText('anderes Wort')).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
});

test('a synonym card asks in English and takes any one of its synonyms', async ({
  page,
  signUp,
}) => {
  await signUp({
    courses: [
      {
        kind: 'language',
        name: 'Englisch',
        targetLanguage: 'en',
        practisesRelatedWords: true,
        books: [
          {
            name: 'Green Line 5',
            units: [
              {
                name: 'Unit 1',
                words: [
                  word('hostile', 'feindselig', 'due', {
                    related: {
                      synonyms: ['unfriendly', 'aggressive'],
                      antonyms: [],
                    },
                  }),
                ],
              },
            ],
            words: [],
          },
        ],
      },
    ],
  });
  await modelAnswers(
    'peaceable',
    judgeVerdict({ meaning: { ok: false, note: 'Das ist ein Gegenteil.' } }),
  );
  await page.getByRole('link', { name: '3 Karten üben' }).click();
  await page.getByRole('radio', { name: synonyms }).check();
  await page.getByRole('link', { name: '1 Karte starten' }).click();

  // The card asks in English, as a test would.
  await expect(page.getByText('Synonym of', { exact: true })).toHaveAttribute(
    'lang',
    'en',
  );
  await expect(page.getByRole('heading', { name: 'hostile' })).toHaveAttribute(
    'lang',
    'en',
  );
  const answer = page.getByLabel('Deine Antwort');
  await expect(answer).toBeFocused();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await answerWith(page, 'peaceable');

  // A miss shows every synonym, and any one of them may be written out.
  await expect(
    page.getByRole('status').getByText('unfriendly, aggressive'),
  ).toHaveAttribute('lang', 'en');
  const retype = page.getByLabel('Schreib die Antwort ab');
  await expect(retype).toBeFocused();
  await retype.fill('peaceable');
  await retype.press('Enter');
  await expect(
    page.getByText('Noch nicht ganz. Schreib eines der Wörter genau so ab.'),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await retype.fill('aggressive');
  await retype.press('Enter');
  await expect(page.getByText('Nachrunde', { exact: true })).toBeVisible();
  await answerWith(page, 'unfriendly');
  await page.getByRole('button', { exact: true, name: 'Weiter' }).click();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Für jetzt geschafft' }),
  ).toBeFocused();
});
