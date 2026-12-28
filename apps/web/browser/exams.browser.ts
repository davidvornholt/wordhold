import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { failOnPageErrors } from '@davidvornholt/browser-testing/page-errors';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { earlierBook, holidays, openCourse, sport } from './course-library';
import { test } from './journey';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const holidaysPattern = /Unit 3 – Holidays/u;
const openHolidaysPattern = /^Einzeln wählen \(.*Unit 3 – Holidays\)$/u;
const beachPattern = /^the beach/u;
const examPathPattern = /\/courses\/(?<course>[^/]+)\/exams\/(?<exam>[^/?]+)$/u;
const studyPathPattern = /\/study\?/u;
const chartPattern = /^Richtig je Runde: \S+ 50 %, \S+ 67 %$/u;
const lastRoundPattern = /^Letzte Runde, /u;

type Direction = 'to_target' | 'to_native';
// One answer of a round: the word, the direction it was asked in, and the
// rating of its first answer, where 1 is wrong.
type Answer = readonly [string, Direction, number];
type Round = {
  readonly hoursAgo: number;
  readonly answers: ReadonlyArray<Answer>;
};

// Rounds the learner went through before: each asks every learned card of
// the test, and the answers given in it are stored as reviews of that round.
const writeRounds = (examId: string, rounds: ReadonlyArray<Round>) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const cards = yield* sql<{
      readonly id: string;
      readonly target: string;
      readonly direction: Direction;
    }>`
      select c.id, e.target_text as target, c.direction::text as direction
      from exam_entries xe
      join entries e on e.id = xe.entry_id
      join cards c on c.entry_id = e.id
      where xe.exam_id = ${examId}
        and c.direction in ('to_target', 'to_native')
    `;
    for (const round of rounds) {
      const [stored] = yield* sql<{ readonly id: string }>`
        insert into exam_rounds (exam_id, started_at)
        values (${examId}, now() - ${round.hoursAgo} * interval '1 hour')
        returning id
      `;
      const roundId = stored?.id ?? '';
      for (const card of cards) {
        yield* sql`
          insert into exam_round_cards (round_id, card_id)
          values (${roundId}, ${card.id})
        `;
        const answer = round.answers.find(
          ([target, direction]) =>
            target === card.target && direction === card.direction,
        );
        if (answer !== undefined) {
          yield* sql`
            insert into reviews (card_id, reviewed_at, rating, answer_text,
              exam_round_id)
            values (${card.id},
              now() - ${round.hoursAgo} * interval '1 hour'
                + interval '1 minute',
              ${answer[2]}, '', ${roundId})
          `;
        }
      }
    }
  });

// The learner's cards of the test count as not learned yet again, as when
// the test's words are swapped for new ones.
const unlearnTheTest = (examId: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    yield* sql`
      update cards c set introduced_at = null
      from exam_entries xe
      where xe.exam_id = ${examId} and c.entry_id = xe.entry_id
    `;
  });

// Older tests of the course, made before this one or after it.
const addExams = (
  courseId: string,
  exams: ReadonlyArray<readonly [string, number]>,
) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    for (const [name, hoursAgo] of exams) {
      yield* sql`
        insert into exams (course_id, name, directions, created_at)
        values (${courseId}, ${name}, '{to_target,to_native}',
          now() - ${hoursAgo} * interval '1 hour')
      `;
    }
  });

const learnsOneWayOnly = (userId: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    yield* sql`
      update courses set directions = '{to_target}' where owner_id = ${userId}
    `;
  });

const right = 3;
const wrong = 1;
// The first finished round had half right; the second finished one two
// thirds, with the suitcase one way and the holiday the other way wrong.
// A round started between them was given up, and the newest one is
// underway.
const pastRounds: ReadonlyArray<Round> = [
  {
    hoursAgo: 72,
    answers: [
      ['memory', 'to_target', right],
      ['memory', 'to_native', right],
      ['the suitcase', 'to_target', wrong],
      ['the suitcase', 'to_native', wrong],
      ['the holiday', 'to_target', wrong],
      ['the holiday', 'to_native', right],
    ],
  },
  {
    hoursAgo: 48,
    answers: [
      ['memory', 'to_target', right],
      ['the holiday', 'to_native', wrong],
    ],
  },
  {
    hoursAgo: 24,
    answers: [
      ['memory', 'to_target', right],
      ['memory', 'to_native', right],
      ['the suitcase', 'to_target', wrong],
      ['the suitcase', 'to_native', right],
      ['the holiday', 'to_target', right],
      ['the holiday', 'to_native', wrong],
    ],
  },
  { hoursAgo: 1, answers: [['memory', 'to_target', right]] },
];

const tests = (page: Page) => page.getByRole('region', { name: 'Tests' });
const figures = (page: Page) => page.getByRole('definition');
// A missed word as it is read out. Its letters are drawn beside that text,
// hidden from assistive technology.
const missedPrompts = (page: Page) =>
  page
    .getByRole('list', { name: 'In der letzten Runde falsch' })
    .getByRole('listitem')
    .locator('span.sr-only');

// A test covers whole units, with single words left out after opening one.
// The course learns only one way round, but the test asks both.
const aTestIsPutTogether = async (page: Page) => {
  await tests(page).getByRole('link', { name: 'Neuer Test' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Neuer Test' }),
  ).toBeVisible();
  await expect(
    page.getByText('In den Einstellungen ausgeschaltet: Englisch → Deutsch', {
      exact: false,
    }),
  ).toBeVisible();
  const unit = page.getByRole('checkbox', { name: holidaysPattern });
  await unit.check();
  await expect(page.getByText('4 ausgewählt', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: openHolidaysPattern }).click();
  await page.getByRole('checkbox', { name: beachPattern }).uncheck();
  await expect(unit).toHaveAttribute('aria-checked', 'mixed');
  await expect(page.getByText('3 ausgewählt', { exact: true })).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  const save = page.getByRole('button', { name: 'Test anlegen' });
  await save.click();
  await expect(page.getByText('Gib dem Test einen Namen.')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.getByRole('textbox', { name: 'Name' }).fill('Vokabeltest Unit 3');
  await save.click();
};

// A new test asks its learned cards and has no standing yet.
const aNewTestWaitsForItsFirstRound = async (page: Page) => {
  await expect(
    page.getByRole('heading', { level: 1, name: 'Vokabeltest Unit 3' }),
  ).toBeVisible();
  await expect(
    page.getByText(
      '3 Vokabeln · Deutsch → Englisch, Englisch → Deutsch · 6 Karten je Runde',
    ),
  ).toBeVisible();
  await expect(
    page.getByText('Sobald du eine Runde abgeschlossen hast', { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Runde starten' }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

const anOutdatedPageKeepsTheOpenRound = async (page: Page) => {
  await page.getByRole('button', { name: 'Runde starten' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Zu diesem Test läuft schon eine Runde. Setze sie fort oder beginne neu.',
  );
  await expect(
    page.getByRole('link', { name: 'Runde fortsetzen' }),
  ).toBeVisible();
  await expect(page.getByText('läuft · 1 von 6 beantwortet')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

// The standing is numbers only: the last finished round and how its cards
// went, the change, and each round's share right. The missed cards show
// only what they ask, and a given-up round stays in the history.
const theStandingShowsTheRounds = async (page: Page) => {
  await page.reload();
  await expect(
    page.getByText('4 von 6 richtig · 17 Prozentpunkte besser als davor', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByRole('img', { name: chartPattern })).toBeVisible();
  await expect(page.getByRole('term')).toHaveText([
    lastRoundPattern,
    'zweimal richtig',
    'nur zuletzt richtig',
    'falsch',
  ]);
  await expect(figures(page)).toHaveText(['67 %', '2', '2', '2']);
  await expect(missedPrompts(page)).toHaveText(['der Koffer', 'the holiday']);
  await expect(
    page.getByText('abgebrochen · 2 von 6 beantwortet'),
  ).toBeVisible();
  await expect(page.getByText('läuft · 1 von 6 beantwortet')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Runde fortsetzen' }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Diese Fehler üben' }).click();
  await expect(page).toHaveURL(studyPathPattern);
  await page.goBack();
};

// The course page shows its three newest tests and folds the older ones
// away, one click from opening.
const olderTestsFoldAway = async (page: Page) => {
  await page.getByRole('link', { name: 'Englisch' }).click();
  for (const name of [
    'Wortschatz Holidays',
    'Vokabeltest Unit 3',
    'Vokabeltest Unit 2',
  ]) {
    await expect(tests(page).getByRole('link', { name })).toBeVisible();
  }
  const older = tests(page).getByRole('link', { name: 'Vokabeltest Unit 1' });
  await expect(older).toBeHidden();
  await tests(page).getByText('2 weitere Tests', { exact: true }).click();
  await expect(older).toBeVisible();
  await expect(
    tests(page).getByRole('link', { name: 'Unregelmäßige Verben' }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await older.click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Vokabeltest Unit 1' }),
  ).toBeVisible();
};

// A round begun before the test lost its learned cards can still be
// continued, but not started over.
const anOpenRoundOutlivesItsLearnedCards = async (
  page: Page,
  examPath: string,
) => {
  await page.goto(examPath);
  await expect(
    page.getByRole('link', { name: 'Runde fortsetzen' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Neu beginnen' })).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Jetzt kennenlernen' }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

test('a test is put together, shows its standing and folds away behind newer ones', async ({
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
          { name: 'Green Line 3', units: [holidays, sport], words: [] },
        ],
      },
    ],
  });
  await database(learnsOneWayOnly(userId));
  await openCourse(page, 'Englisch');
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  await aTestIsPutTogether(page);
  await aNewTestWaitsForItsFirstRound(page);
  const examPath = new URL(page.url()).pathname;
  const ids = examPathPattern.exec(examPath)?.groups;
  await database(writeRounds(ids?.exam ?? '', pastRounds));
  await anOutdatedPageKeepsTheOpenRound(page);
  await theStandingShowsTheRounds(page);
  await database(
    addExams(ids?.course ?? '', [
      ['Wortschatz Holidays', 0],
      ['Vokabeltest Unit 2', 2],
      ['Vokabeltest Unit 1', 96],
      ['Unregelmäßige Verben', 120],
    ]),
  );
  await olderTestsFoldAway(page);
  await database(unlearnTheTest(ids?.exam ?? ''));
  await anOpenRoundOutlivesItsLearnedCards(page, examPath);
  await expect(failOnPageErrors(page)).resolves.toBeUndefined();
});
