import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import {
  type SampleCourse,
  word,
} from '../src/features/sample-data/content/sample-models';
import { test } from './journey';
import { watchWayBack, wayBackTaken } from './way-back';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const daysInWeek = 7;
const knownCount = /^(?<known>\d+) von (?<entries>\d+) sicher$/u;
const coursePage = /\/courses\/[\w-]+$/u;
const fragileSitting = /\/study\?selection=[\w-]+&mode=practice&from=fragile$/u;
const practicePage = /\/courses\/[\w-]+\/practice/u;
const startPage = /\/$/u;
const expectedAnswer = /Erwartet: (?<solution>.+?)\./u;
const firstReview = /erste Abfrage/u;
const backlog = /noch kennenlernen/u;

// The words in these courses were last answered two or more days ago, so
// whatever the time of day, no day of the streak has been practised yet.
const longCourseName = 'Englisch für Fortgeschrittene';
const english: SampleCourse = {
  kind: 'language',
  name: longCourseName,
  targetLanguage: 'en',
  practisesRelatedWords: false,
  books: [
    {
      name: 'Green Line 3',
      units: [
        {
          name: 'Unit 1',
          words: [
            word('the harbour', 'der Hafen', 'due'),
            word('the memory', 'die Erinnerung', 'fragile'),
            word('the lighthouse', 'der Leuchtturm', 'known'),
            word('the tide', 'die Gezeiten', 'unmet'),
          ],
        },
      ],
      words: [],
    },
  ],
};
const french: SampleCourse = {
  kind: 'language',
  name: 'Französisch',
  targetLanguage: 'fr',
  practisesRelatedWords: false,
  books: [
    {
      name: 'Découvertes 1',
      units: [
        {
          name: 'Unité 1',
          words: [
            word('la maison', 'das Haus', 'due'),
            word('le jardin', 'der Garten', 'due'),
            word('la fenêtre', 'das Fenster', 'due'),
          ],
        },
      ],
      words: [],
    },
  ],
};
const biology: SampleCourse = {
  kind: 'terms',
  name: 'Biologie',
  terms: [
    {
      term: 'Enzym',
      definition: 'Eiweiß, das eine chemische Reaktion beschleunigt.',
      keyPoints: ['ein Eiweiß', 'beschleunigt eine Reaktion'],
      progress: 'due',
    },
  ],
};
const poems: SampleCourse = {
  kind: 'texts',
  name: 'Gedichte',
  texts: [
    {
      title: 'Spruch zum Aufbruch',
      text: 'Wer losgeht, muss nicht alles wissen.',
      progress: 'unmet',
    },
  ],
};

// The word is due in the direction that asks for the English word, and was
// answered in the other one lately, so the overview may show its German side
// only, the side that is not an answer today.
const askEnglishOnly = (userId: string, target: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    yield* sql`update cards set due_at = now() + interval '7 days'
      where direction = 'to_native' and entry_id in (
        select e.id from entries e join courses c on c.id = e.course_id
        where c.owner_id = ${userId} and e.target_text = ${target})`;
  });

const entryIdOf = (userId: string, target: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const [row] = yield* sql<{ readonly id: string }>`select e.id
      from entries e join courses c on c.id = e.course_id
      where c.owner_id = ${userId} and e.target_text = ${target}`;
    return row?.id;
  });

const savedSelectionEntries = (selectionId: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const [row] = yield* sql<{ readonly entryIds: ReadonlyArray<string> }>`
      select entry_ids::text[] as "entryIds"
      from study_selections where id = ${selectionId}
    `;
    return row?.entryIds;
  });

// How much of a course is known, as words and as a bar.
const expectKnownBar = async (page: Page): Promise<void> => {
  const column = page.getByRole('listitem').filter({
    has: page.getByRole('heading', { level: 3, name: longCourseName }),
  });
  const { known = '0', entries = '1' } =
    knownCount.exec((await column.getByText(knownCount).textContent()) ?? '')
      ?.groups ?? {};
  const bar = column.locator('[data-known-bar]');
  const [whole, solid] = await Promise.all([
    bar.boundingBox(),
    bar.locator('span').first().boundingBox(),
  ]);
  expect((solid?.width ?? 0) / (whole?.width ?? 1)).toBeCloseTo(
    Number(known) / Number(entries),
    2,
  );
};

// The courses, each kind on its stretch, and the words that slip below
// them.
const expectCourseFloor = async (page: Page): Promise<void> => {
  // The courses stand above the Wackelkandidaten, languages first.
  const sections = await page
    .getByRole('heading', { level: 2 })
    .allTextContents();
  expect(sections.indexOf('Sprachen')).toBeGreaterThanOrEqual(0);
  expect(sections.indexOf('Sprachen')).toBeLessThan(sections.indexOf('Fächer'));
  expect(sections.indexOf('Fächer')).toBeLessThan(
    sections.indexOf('Sammlungen'),
  );
  expect(sections.indexOf('Sammlungen')).toBeLessThan(
    sections.indexOf('Wackelkandidaten'),
  );
  // A name stands in letters and is read once; one too long to stand in
  // letters is set as text.
  const frenchName = page.getByRole('heading', {
    level: 3,
    name: 'Französisch',
  });
  await expect(frenchName.locator('.word')).toHaveCount(1);
  const longName = page.getByRole('heading', {
    level: 3,
    name: longCourseName,
  });
  await expect(longName.locator('.word')).toHaveCount(0);

  // Only the side that is not an answer today stands among the words that
  // slip, and it is not a control of its own.
  const fragile = page
    .getByRole('listitem')
    .filter({ hasText: 'die Erinnerung' });
  // Both directions were missed twice.
  await expect(fragile).toContainText(`4× daneben · ${longCourseName}`);
  await expect(fragile).not.toContainText('the memory');
  await expect(fragile.getByRole('link')).toHaveCount(0);
  await expect(fragile.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Neues Fach' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Neue Sammlung' }),
  ).toBeVisible();
};

// Enter presses the key of the overview, which opens the busiest course's
// practice; one card is answered there.
const practiseOneCardFromTheKey = async (page: Page): Promise<void> => {
  // Enter presses the key of the overview.
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(practicePage);
  await page.getByText('Deutsch → Französisch').click();
  await page.getByRole('link', { name: '3 Karten starten' }).click();

  // Escape leaves a practice round only while no answer is typed.
  const answer = page.getByLabel('Deine Antwort');
  await expect(answer).toBeFocused();
  await watchWayBack(page);
  await answer.fill('la mai');
  await page.keyboard.press('Escape');
  expect(await wayBackTaken(page)).toBe(0);
  await expect(answer).toHaveValue('la mai');
  await page.getByRole('button', { name: 'Prüfen' }).focus();
  await page.keyboard.press('Escape');
  expect(await wayBackTaken(page)).toBe(0);
  await expect(answer).toHaveValue('la mai');
  await answer.fill('');

  // One card answered: today is practised and the streak begins.
  await page.getByRole('button', { name: 'Weiß ich nicht' }).click();
  const { solution = '' } =
    expectedAnswer.exec(
      (await page.getByText(expectedAnswer).first().textContent()) ?? '',
    )?.groups ?? {};
  await page.getByLabel('Schreib die Antwort ab').fill(solution);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(answer).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(startPage);
};

test('the overview leads to the busiest course, every course and the words that slip', async ({
  page,
  database,
  signUp,
}) => {
  const member = await signUp({
    name: 'Mira',
    courses: [english, french, biology, poems],
  });
  await database(askEnglishOnly(member.userId, 'the memory'));
  await page.reload();

  // Today's cards and the one action, which names the course it opens
  // because the cards are spread over several.
  await expect(
    page.getByRole('heading', { level: 1, name: '10 Karten bereit' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Jetzt üben' })).toHaveCount(0);
  const busiest = page.getByRole('link', {
    name: 'Französisch üben · 6 Karten',
  });
  await expect(busiest).toBeVisible();
  await expect(page.getByRole('link', { name: '6 Karten üben' })).toBeVisible();
  await expect(page.getByRole('link', { name: '3 Karten üben' })).toBeVisible();
  await expect(page.getByRole('link', { name: '1 Karte üben' })).toBeVisible();
  await expect(page.getByText('Neue Texte verfügbar')).toBeVisible();

  const week = page.getByRole('list', { name: 'Die letzten sieben Tage' });
  await expect(week.getByRole('listitem')).toHaveCount(daysInWeek);
  await expect(week.getByText('Heute: nicht geübt')).toBeAttached();
  await expect(page.getByText('Noch keine Serie')).toBeVisible();

  await expectKnownBar(page);

  // The wordmark is read once, though its letters stand over its text.
  await expect(
    page.getByRole('link', { name: 'Wordhold', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Angemeldet als Mira')).toBeVisible();

  await expectCourseFloor(page);
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  // A name opens its course, and Escape takes the way back.
  await page
    .getByRole('heading', { level: 3, name: longCourseName })
    .getByRole('link')
    .click();
  await expect(page).toHaveURL(coursePage);
  await expect(page.getByRole('link', { name: 'Übersicht' })).toHaveAttribute(
    'aria-keyshortcuts',
    'Escape',
  );
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(startPage);

  // The Wackelkandidaten start a sitting of exactly those words.
  await page.getByRole('button', { name: 'Wackelkandidaten üben' }).click();
  await expect(page).toHaveURL(fragileSitting);
  expect(
    await database(
      savedSelectionEntries(
        new URL(page.url()).searchParams.get('selection') ?? '',
      ),
    ),
  ).toEqual([await database(entryIdOf(member.userId, 'the memory'))]);
  await expect(page.getByRole('link', { name: 'Übersicht' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(busiest).toBeVisible();

  await practiseOneCardFromTheKey(page);
  await expect(page.getByText('1 Tag in Folge')).toBeVisible();
  await expect(week.getByText('Heute: geübt')).toBeAttached();
});

test('a day with nothing left to repeat leads to new words and empty courses', async ({
  page,
  signUp,
}) => {
  await signUp({
    name: 'Mira',
    courses: [
      {
        kind: 'language',
        name: 'Englisch',
        targetLanguage: 'en',
        practisesRelatedWords: false,
        books: [
          {
            name: 'Green Line 3',
            units: [
              {
                name: 'Unit 1',
                words: [
                  word('the harbour', 'der Hafen', 'known'),
                  word('the island', 'die Insel', 'mastered'),
                  word('the lighthouse', 'der Leuchtturm', 'unmet'),
                  word('the wave', 'die Welle', 'unmet'),
                ],
              },
            ],
            words: [],
          },
        ],
      },
      {
        kind: 'language',
        name: 'Spanisch',
        targetLanguage: 'es',
        practisesRelatedWords: false,
        books: [],
      },
    ],
  });

  await expect(
    page.getByRole('heading', { level: 1, name: 'Alles für heute wiederholt' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Jetzt üben' })).toHaveCount(0);
  await expect(page.getByText('Nächster Termin').first()).toBeVisible();
  // A resting course leads with its new words without counting them out.
  await expect(page.getByText('Neue Vokabeln verfügbar')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Neue Vokabeln kennenlernen' }),
  ).toBeVisible();
  await expect(page.getByText(firstReview)).toHaveCount(0);
  await expect(page.getByText(backlog)).toHaveCount(0);
  // A course without words offers its first page.
  const spanish = page.getByRole('listitem').filter({
    has: page.getByRole('heading', { level: 3, name: 'Spanisch' }),
  });
  await expect(spanish.getByText('Noch keine Vokabeln.')).toBeVisible();
  await expect(
    spanish.getByRole('link', { name: 'Erste Seite fotografieren' }),
  ).toBeVisible();
  await expect(page.getByText('Noch keine Serie')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
});
