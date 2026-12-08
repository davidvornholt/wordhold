import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import { word } from '../src/features/sample-data/content/sample-models';
import { modelAnswers } from './fake-providers/script';
import { test } from './journey';
import {
  askedWord,
  judgeVerdict,
  playedAudio,
  recordAudio,
} from './practice-sittings';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const toEnglish = /Deutsch → Englisch/u;

const words = {
  'der Fluss': 'the river',
  'der Wald': 'the forest',
  'die Wiese': 'the meadow',
} as Record<string, string>;

// The answers the page sent to the server, in order.
const sentAnswers = (page: Page) => {
  const sent: Array<string> = [];
  page.on('request', (request) => {
    const body = request.postData() ?? '';
    if (
      request.url().includes('/_serverFn/') &&
      body.includes('wrongAnswerResolution')
    ) {
      sent.push(body);
    }
  });
  return (answer: string) => sent.filter((body) => body.includes(answer));
};

// Moves the card the learner is asked about on by `by` revisions, as if
// another device had answered it.
const shiftRevision = (userId: string, english: string, by: number) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    yield* sql`update cards c set revision = c.revision + ${by}
      from entries e join courses co on co.id = e.course_id
      where c.entry_id = e.id and co.owner_id = ${userId}
        and e.target_text = ${english} and c.direction = 'to_target'`;
  });

// Whether Playwright gave up on an action, such as typing into a field
// that is locked.
const refused = (action: Promise<unknown>) =>
  action.then(
    () => false,
    () => true,
  );

test('a card sends its answer once, again after a lost connection, and anew after the server refused it', async ({
  page,
  signUp,
  database,
}) => {
  await page.addInitScript(recordAudio);
  const member = await signUp({
    courses: [
      {
        kind: 'language',
        name: 'Englisch',
        targetLanguage: 'en',
        practisesRelatedWords: false,
        books: [
          {
            name: 'Green Line 2',
            units: [
              {
                name: 'Unit 5',
                words: Object.entries(words).map(([german, english]) =>
                  word(english, german, 'due', {
                    example: {
                      target: `On Sunday we went to ${english}.`,
                      native: `Am Sonntag waren wir dort: ${german}.`,
                    },
                  }),
                ),
              },
            ],
            words: [],
          },
        ],
      },
    ],
  });
  const sent = sentAnswers(page);
  // The judge takes its time, so the first card waits for its verdict.
  await modelAnswers('frozenanswer', judgeVerdict(), { delayMs: 4000 });
  await page.getByRole('link', { name: '6 Karten üben' }).click();
  await page.getByRole('radio', { name: toEnglish }).check();
  await page.getByRole('link', { name: '3 Karten starten' }).click();
  const answer = page.getByLabel('Deine Antwort');
  const alert = page.getByRole('alert');
  const reconnecting = page.getByText('Verbindung wird wiederhergestellt …');

  // An answer sent twice at once goes to the server once, and stays as it
  // was sent while the server checks it.
  await answer.fill('frozenanswer');
  const submitTwice = () =>
    page.locator('form').evaluate((form: HTMLFormElement) => {
      form.requestSubmit();
      form.requestSubmit();
    });
  await submitTwice();
  await expect(answer).toBeDisabled();
  await expect(answer).toHaveValue('frozenanswer');
  expect(await refused(answer.fill('changed', { timeout: 250 }))).toBe(true);
  await submitTwice();
  expect(sent('frozenanswer')).toHaveLength(1);
  await expect(answer).toHaveValue('frozenanswer');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expect(page.getByText('Noch nicht sicher')).toBeVisible();
  expect(sent('frozenanswer')).toHaveLength(1);
  // The verdict plays the sentence once.
  await expect.poll(() => playedAudio(page)).toHaveLength(1);
  const retype = page.getByLabel('Schreib die Antwort ab');
  const firstWord = words[await askedWord(page)] ?? '';
  await retype.fill(firstWord);
  await retype.press('Enter');

  // A request lost on the way is sent again without a word to the learner.
  await expect(page.getByText('1 von 3 Karten bearbeitet')).toBeVisible();
  const lostWord = words[await askedWord(page)] ?? '';
  let lost = false;
  await page.route('**/_serverFn/**', async (route) => {
    if (!lost && (route.request().postData() ?? '').includes(lostWord)) {
      lost = true;
      await route.abort('connectionfailed');
      return;
    }
    await route.fallback();
  });
  await answer.fill(lostWord);
  await answer.press('Enter');
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  expect(lost).toBe(true);
  expect(sent(lostWord)).toHaveLength(2);
  await expect(alert).toHaveCount(0);
  await expect(reconnecting).toHaveCount(0);
  await page.unrouteAll();
  await page.getByRole('button', { exact: true, name: 'Weiter' }).click();

  // An answer the server refuses, because the card was answered elsewhere,
  // unlocks the card for another answer.
  await expect(page.getByText('2 von 3 Karten bearbeitet')).toBeVisible();
  const refusedWord = words[await askedWord(page)] ?? '';
  await database(shiftRevision(member.userId, refusedWord, 1));
  await answer.fill('staleanswer');
  await answer.press('Enter');
  await expect(alert).toHaveText(
    'Diese Karte wurde bereits beantwortet. Lade die Übung neu.',
  );
  await expect(answer).toBeEnabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await database(shiftRevision(member.userId, refusedWord, -1));
  await answer.fill(refusedWord);
  await page.getByRole('button', { name: 'Prüfen' }).click();
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  await expect(alert).toHaveCount(0);
  expect(sent('staleanswer')).toHaveLength(1);
  expect(sent(refusedWord)).toHaveLength(1);
});
