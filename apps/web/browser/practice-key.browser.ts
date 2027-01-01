import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { mobileDeviceTag } from '@davidvornholt/browser-testing/playwright-config';
import { expect, type Page } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import { word } from '../src/features/sample-data/content/sample-models';
import { modelAnswers, modelFails } from './fake-providers/script';
import { test } from './journey';
import {
  dueCourse,
  expectNearlySamePlace,
  firstCourseId,
  judgedAnswer,
  judgeRejects,
  judgeVerdict,
  keyPlace,
  openPractice,
  type Place,
  promptOf,
} from './practice-card';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// A learner answers card after card with the hand on one key and the eyes
// on one line. A verdict says anything from a word to a paragraph, and none
// of it may move the key, on a desk or on a phone.

const LONG_ATTEMPT = 'the long summer holidays in the south of France';

// The cards of the sitting, by prompt: the answer that is right, and what
// the learner does on the card the first time it is asked.
type Visit = (page: Page, open: Place) => Promise<void>;

const answerWith = async (page: Page, answer: string) => {
  const field = page.getByLabel('Deine Antwort');
  await field.fill(answer);
  await field.press('Enter');
};

const moveOn = (page: Page) =>
  page.getByRole('button', { exact: true, name: 'Weiter' }).press('Enter');

const firstVisits: ReadonlyMap<string, Visit> = new Map<string, Visit>([
  // A right answer with a sentence to show.
  [
    'Erinnerung',
    async (page, open) => {
      await answerWith(page, 'memory');
      await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
      await expect(
        page.getByText('This memory still makes me smile.'),
      ).toBeVisible();
      expect(await keyPlace(page, 'Weiter')).toEqual(open);
      await moveOn(page);
    },
  ],
  // A missed answer the judge explains, which is written out, first wrongly,
  // then rightly, which frees the key.
  [
    'Ferien',
    async (page, open) => {
      await answerWith(page, 'holidei');
      await expect(
        page.getByText('Einmal abschreiben, dann geht es weiter.'),
      ).toBeVisible();
      await expect(page.getByText('Das bedeutet etwas anderes.')).toBeVisible();
      expect(await keyPlace(page, 'Weiter')).toEqual(open);
      expect(await scanWcag22AaViolations(page)).toEqual([]);
      const copy = page.getByLabel('Schreib die Antwort ab');
      await copy.fill('holidae');
      await copy.press('Enter');
      await expect(
        page.getByText('Noch nicht ganz. Schreib die Vokabel genau so ab.'),
      ).toBeVisible();
      expect(await keyPlace(page, 'Weiter')).toEqual(open);
      await copy.fill('holiday');
      await expect(
        page.getByRole('button', { exact: true, name: 'Weiter' }),
      ).toBeEnabled();
      expect(await keyPlace(page, 'Weiter')).toEqual(open);
      await copy.press('Enter');
    },
  ],
  // An answer just as the book has it, with no sentence to show, leaves
  // nothing to say under the key, so nothing there may take up room.
  [
    'Koffer',
    async (page, open) => {
      await answerWith(page, 'suitcase');
      await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
      expect(await keyPlace(page, 'Weiter')).toEqual(open);
      const key = page.getByRole('button', { exact: true, name: 'Weiter' });
      const column = key.locator(
        'xpath=ancestor::*[contains(@class,"gap-y-5")][1]',
      );
      await expect
        .poll(async () => {
          const keyBox = await key.boundingBox();
          const columnBox = await column.boundingBox();
          return (
            (columnBox?.y ?? 0) +
            (columnBox?.height ?? 0) -
            ((keyBox?.y ?? 0) + (keyBox?.height ?? 0))
          );
        })
        .toBe(0);
      await moveOn(page);
    },
  ],
  // A right answer in other words than the book's, which the judge accepts
  // and notes the difference of.
  [
    'Reise',
    async (page, open) => {
      await answerWith(page, 'voyage');
      await expect(page.getByText('Im Buch')).toBeVisible();
      await expect(
        page.getByText(
          'Deine Antwort wurde als gültige Alternative gespeichert.',
        ),
      ).toBeVisible();
      expect(await keyPlace(page, 'Weiter')).toEqual(open);
      expect(await scanWcag22AaViolations(page)).toEqual([]);
      await moveOn(page);
    },
  ],
  // A right answer under a note on spelling.
  [
    'Jugendlicher',
    async (page, open) => {
      await answerWith(page, 'adolescent');
      await expect(page.getByText('Stolperstelle')).toBeVisible();
      expect(await keyPlace(page, 'Weiter')).toEqual(open);
      await moveOn(page);
    },
  ],
  // An answer the judge could not check counts for nothing. On a phone its
  // verdict takes two lines, so the key is not measured.
  [
    'Gepäck',
    async (page) => {
      await answerWith(page, 'luggidge');
      await expect(
        page.getByText(
          'Der KI-Prüfer ist gerade nicht erreichbar; die Antwort wurde nicht gewertet.',
        ),
      ).toBeVisible();
      expect(await scanWcag22AaViolations(page)).toEqual([]);
      await moveOn(page);
    },
  ],
  // A phrase that fits its line while it is typed stays on it once it is
  // judged.
  [
    'übermorgen',
    async (page, open) => {
      await answerWith(page, 'the day after tomorrow');
      await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
      expectNearlySamePlace(await keyPlace(page, 'Weiter'), open);
      await moveOn(page);
    },
  ],
  // A long attempt at a missed word is cut short beside the verdict rather
  // than given a line of its own.
  [
    'die Sommerferien',
    async (page, open) => {
      await answerWith(page, LONG_ATTEMPT);
      await expect(page.getByText('Noch nicht sicher')).toBeVisible();
      expectNearlySamePlace(await keyPlace(page, 'Weiter'), open);
      const copy = page.getByLabel('Schreib die Antwort ab');
      await copy.fill('the summer holidays');
      await copy.press('Enter');
    },
  ],
]);

const rightAnswers: ReadonlyMap<string, string> = new Map([
  ['Erinnerung', 'memory'],
  ['Ferien', 'holiday'],
  ['Koffer', 'suitcase'],
  ['Reise', 'journey'],
  ['Jugendlicher', 'adolescent'],
  ['Gepäck', 'luggage'],
  ['übermorgen', 'the day after tomorrow'],
  ['die Sommerferien', 'the summer holidays'],
]);

// Three things may still move the key down, and are left out here: an
// answer too long for the line even at its smallest size, which scrolls
// while it is typed and is then set as text; a missed phrase longer than a
// phone's line holds in standing letters, which is copied in a field that
// wraps and whose attempt shows in full; and a verdict whose own words need
// a second line, such as the note on an extra exercise on a narrow phone.
test(
  'the key of a word card keeps its place whatever the verdict says',
  {
    tag: mobileDeviceTag,
  },
  async ({ page, signUp, database }) => {
    await judgeRejects('holidei', {
      explanation: 'Das bedeutet etwas anderes.',
    });
    await judgeRejects(LONG_ATTEMPT);
    await modelAnswers(
      judgedAnswer('voyage'),
      judgeVerdict(true, {
        acceptAsAlternative: true,
        explanation: "'voyage' meint meist eine lange Reise übers Meer.",
      }),
    );
    await modelFails(judgedAnswer('luggidge'));
    const member = await signUp({
      courses: [
        dueCourse(
          [...rightAnswers].map(([prompt, target]) => {
            if (target === 'memory') {
              return word(target, prompt, 'due', {
                example: {
                  target: 'This memory still makes me smile.',
                  native:
                    'Diese Erinnerung bringt mich noch immer zum Lächeln.',
                },
              });
            }
            if (target === 'adolescent') {
              return word(target, prompt, 'due', {
                pitfall: {
                  tricky: 'sc',
                  note: 'Wie in „science“ mit sc geschrieben.',
                },
              });
            }
            return [target, prompt] as const;
          }),
        ),
      ],
    });
    await openPractice(page, await firstCourseId(database, member));
    const open = await keyPlace(page, 'Prüfen');
    const seen = new Set<string>();
    const nextCard = page
      .getByRole('button', { exact: true, name: 'Prüfen' })
      .or(page.getByRole('link', { name: 'Zurück zur Übersicht' }));

    // The sitting asks every card, then the missed ones once more.
    for (let card = 0; card < rightAnswers.size + 2; card += 1) {
      const prompt = await promptOf(page);
      expect(await keyPlace(page, 'Prüfen')).toEqual(open);
      const visit = firstVisits.get(prompt);
      if (seen.has(prompt) || visit === undefined) {
        await answerWith(page, rightAnswers.get(prompt) ?? '');
        await moveOn(page);
      } else {
        seen.add(prompt);
        await visit(page, open);
      }
      await expect(nextCard).toBeVisible();
      if (await page.getByLabel('Deine Antwort').isHidden()) {
        break;
      }
    }
    expect(seen.size).toBe(rightAnswers.size);
    await expect(
      page.getByRole('link', { name: 'Zurück zur Übersicht' }),
    ).toBeVisible();
  },
);

// A test of the course that asks one word.
const writeExam = (courseId: string, target: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const [exam] = yield* sql<{ readonly id: string }>`
      insert into exams (course_id, name, directions)
      values (${courseId}, 'Vokabeltest', '{to_target}')
      returning id`;
    yield* sql`insert into exam_entries (exam_id, entry_id)
      select ${exam?.id ?? ''}, id from entries
      where course_id = ${courseId} and target_text = ${target}`;
    return exam?.id ?? '';
  });

// Answers the card shown before the learner does, as another tab would.
const answerElsewhere = (courseId: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    yield* sql`update cards set revision = revision + 1
      where entry_id in (select id from entries where course_id = ${courseId})`;
  });

// Before a test, a translation in other words than the book's leaves the
// card open for another try, and so does an answer the server refuses. The
// notice that says so comes while the learner is still answering, so it
// stands under the key.
test(
  'the key keeps its place while an answer leaves a test card open',
  {
    tag: mobileDeviceTag,
  },
  async ({ page, signUp, database }) => {
    const otherWording = {
      ...judgeVerdict(false, {
        explanation: "Gesucht ist 'acostumbrarse a algo'.",
      }),
      otherWording: true,
      meaning: { ok: true, note: null },
    };
    await modelAnswers(judgedAnswer('adaptarse a algo'), otherWording);
    await modelAnswers(judgedAnswer('habituarse a algo'), otherWording);
    const member = await signUp({
      courses: [
        dueCourse(
          [
            ['acostumbrarse a algo', 'sich an etw. gewöhnen'],
            ['habituarse (a algo)', 'sich (an etw.) gewöhnen'],
          ],
          { name: 'Spanisch', targetLanguage: 'es' },
        ),
      ],
    });
    const courseId = await firstCourseId(database, member);
    const examId = await database(writeExam(courseId, 'acostumbrarse a algo'));
    await page.goto(`/courses/${courseId}/exams/${examId}`);
    await page.getByRole('button', { name: 'Runde starten' }).click();
    const answer = page.getByLabel('Deine Antwort');
    await expect(answer).toBeFocused();
    const open = await keyPlace(page, 'Prüfen');

    await answerWith(page, 'adaptarse a algo');
    await expect(
      page.getByText('Deine Antwort: adaptarse a algo'),
    ).toBeVisible();
    expect(await keyPlace(page, 'Prüfen')).toEqual(open);
    expect(await scanWcag22AaViolations(page)).toEqual([]);

    // A word the course teaches elsewhere adds a line on where.
    await answerWith(page, 'habituarse a algo');
    await expect(
      page.getByText('Deine Antwort: habituarse a algo'),
    ).toBeVisible();
    expect(await keyPlace(page, 'Prüfen')).toEqual(open);

    // The card was answered elsewhere meanwhile, so the server refuses it.
    await database(answerElsewhere(courseId));
    await answerWith(page, 'acostumbrarse a algo');
    await expect(page.getByRole('alert')).toContainText(
      'Diese Karte wurde bereits beantwortet.',
    );
    expect(await keyPlace(page, 'Prüfen')).toEqual(open);
    expect(await scanWcag22AaViolations(page)).toEqual([]);
  },
);

// Phones a little narrower than the one the device tests run on, and a
// phrase that fits their lines at the lines' smallest size, on the
// narrower one with less than two pixels to spare.
const NARROW_PHONES = [390, 378];
const NARROW_FIT = 'to take something into consideration';

test('the key keeps its place under an answer that only just fits a narrow phone', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({
    courses: [
      dueCourse([
        [NARROW_FIT, 'etwas berücksichtigen'],
        [NARROW_FIT, 'etwas in Betracht ziehen'],
      ]),
    ],
  });
  const courseId = await firstCourseId(database, member);
  const answer = page.getByLabel('Deine Antwort');
  for (const width of NARROW_PHONES) {
    await page.setViewportSize({ width, height: 844 });
    await openPractice(page, courseId);
    const open = await keyPlace(page, 'Prüfen');
    await answer.fill(NARROW_FIT);
    // It fits: the field did not scroll.
    expect(
      await answer.evaluate(
        (field: HTMLInputElement) => field.scrollWidth <= field.clientWidth,
      ),
    ).toBe(true);
    await answer.press('Enter');
    await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
    expectNearlySamePlace(await keyPlace(page, 'Weiter'), open);
  }
});
