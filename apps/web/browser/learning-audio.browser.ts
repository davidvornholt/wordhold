import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { ttsAudioProfile } from '@wordhold/ai/tts/speech-text';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import { word } from '../src/features/sample-data/content/sample-models';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { modelFails } from './fake-providers/script';
import { type DatabaseRunner, test } from './journey';
import {
  englishCourse,
  entryIds,
  holdServerCalls,
  learnDirectionLink,
  openUnit,
  unitName,
} from './new-vocabulary';
import { browserDataDir } from './server-address';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// The page's Audio records what it is asked to play and pause instead of
// playing it, so the test can tell what played without speakers and without
// the browser's autoplay rules.
const audioRecorderScript = () => {
  const played: Array<string> = [];
  const paused: Array<string> = [];
  class RecordedAudio {
    readonly source: string;
    onended: (() => void) | null = null;
    constructor(source: string) {
      this.source = source;
    }
    pause() {
      paused.push(this.source);
    }
    play() {
      played.push(this.source);
      return Promise.resolve();
    }
  }
  Object.defineProperty(globalThis, 'Audio', { value: RecordedAudio });
  Object.defineProperty(globalThis, '__audioPlayed', { get: () => played });
  Object.defineProperty(globalThis, '__audioPaused', { get: () => paused });
};

// What played, as the last part of each path: `audio` for the word,
// `example-audio` for its sentence.
const recorded = (page: Page, list: '__audioPlayed' | '__audioPaused') =>
  page.evaluate(
    (name) =>
      (Reflect.get(globalThis, name) as Array<string>).map(
        (source) => source.split('/').at(-1) ?? source,
      ),
    list,
  );

// A word's own recording, as importing or typing the word would have stored
// it: the row and the file it names.
const giveWordAudio = async (
  database: DatabaseRunner,
  entryId: string,
  targetText: string,
) => {
  const path = `audio/${entryId}-word.mp3`;
  await mkdir(join(browserDataDir, 'audio'), { recursive: true });
  await copyFile(
    join(import.meta.dirname, 'fake-providers/speech.mp3'),
    join(browserDataDir, path),
  );
  await database(
    Effect.gen(function* () {
      const sql = yield* Database;
      yield* sql`insert into entry_audio (entry_id, voice, path)
        values (${entryId}, ${ttsAudioProfile(targetText, 'en')}, ${path})`;
    }),
  );
};

// The recorder never fetches what it plays, so the test loads the word's
// recording itself, as the signed-in learner's browser would.
const expectWordAudioServed = async (page: Page) => {
  const [source = ''] = await page.evaluate(
    () => Reflect.get(globalThis, '__audioPlayed') as Array<string>,
  );
  const response = await page.request.get(source);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('audio/mpeg');
};

// The made-up word is this test's own, so its script for the fake model
// matches no other test's requests.
const firstSentence = 'Our quokka memory still makes me smile.';
const secondSentence = 'We spend the quokka holidays by the sea.';

// Leaves the pass while the card's example sentence is still being
// prepared, then lets it arrive.
const leaveWhileTheSentenceIsPrepared = async (
  page: Page,
  example: { readonly release: () => Promise<void> },
  entryId: string,
) => {
  await expect(
    page.getByRole('heading', { level: 2, name: 'die Ferien' }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Beispielsatz wird vorbereitet …' }),
  ).toBeVisible();
  const prepared = page.waitForResponse(
    (response) =>
      response.url().includes('/_serverFn/') &&
      (response.request().postData() ?? '').includes(entryId),
  );
  await page.getByRole('link', { name: unitName }).click();
  await expect(
    page.getByRole('heading', { exact: true, level: 1, name: unitName }),
  ).toBeVisible();
  await example.release();
  await prepared;
  await page.evaluate(
    () => new Promise((resolve) => globalThis.setTimeout(resolve, 200)),
  );
  expect(await recorded(page, '__audioPlayed')).toEqual([
    'audio',
    'example-audio',
  ]);
};

// The example sentence plays on its own once it is ready, instead of the
// word first and the sentence a moment later; a word whose example cannot be
// prepared is learned without one, and plays the word instead.
test('a new word’s example sentence plays once, when it is ready', async ({
  page,
  signUp,
  database,
}) => {
  await modelFails('quokkaphant');
  const { userId } = await signUp({
    courses: [
      englishCourse({
        [unitName]: [
          word('quokkaphant', 'das Quokkafant', 'unmet'),
          word('memory', 'die Erinnerung', 'unmet', {
            example: { target: firstSentence, native: 'Diese Erinnerung.' },
          }),
          word('holiday', 'die Ferien', 'unmet', {
            example: { target: secondSentence, native: 'Die Ferien.' },
          }),
        ],
      }),
    ],
  });
  const ids = await database(entryIds(userId));
  await giveWordAudio(database, ids.get('quokkaphant') ?? '', 'quokkaphant');
  await giveWordAudio(database, ids.get('memory') ?? '', 'memory');
  await page.addInitScript(audioRecorderScript);
  await page.reload();
  // Preparing an example takes as long as the model and speech take. The
  // requests for the two sentences are held until the test lets them go.
  const firstExample = await holdServerCalls(page, (body) =>
    body.includes(ids.get('memory') ?? 'missing'),
  );
  const secondExample = await holdServerCalls(page, (body) =>
    body.includes(ids.get('holiday') ?? 'missing'),
  );
  await openUnit(page);
  await learnDirectionLink(
    page,
    'Deutsch → Englisch',
    '3 Vokabeln kennenlernen',
  ).click();

  const field = page.getByLabel('Schreib die Antwort');
  const preparing = page
    .getByRole('status')
    .filter({ hasText: 'Beispielsatz wird vorbereitet …' });
  const stop = page.getByRole('button', { name: 'Audio stoppen' });
  const playWord = page.getByRole('button', { name: 'Wort anhören' });
  const playSentence = page.getByRole('button', { name: 'Satz anhören' });

  // The model cannot write an example, so the word plays instead.
  await expect(
    page.getByRole('heading', { level: 2, name: 'das Quokkafant' }),
  ).toBeVisible();
  await expect.poll(() => recorded(page, '__audioPlayed')).toEqual(['audio']);
  await expectWordAudioServed(page);
  await expect(preparing).toHaveCount(0);
  await stop.click();
  await expect(playWord).toBeVisible();
  await field.fill('quokkaphant');
  await field.press('Enter');

  // The next word shows at once and waits for its sentence, playing nothing.
  await expect(
    page.getByRole('heading', { level: 2, name: 'die Erinnerung' }),
  ).toBeVisible();
  await expect(
    page.getByText('1 von 3 Vokabeln kennengelernt · Deutsch → Englisch'),
  ).toBeVisible();
  await expect(field).toBeFocused();
  await expect(preparing).toBeVisible();
  await expect(page.getByText(firstSentence)).toHaveCount(0);
  await expect(playWord).toBeVisible();
  await expect(playSentence).toHaveCount(0);
  expect(await recorded(page, '__audioPlayed')).toEqual(['audio']);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  // The sentence plays as it arrives, so its button offers to stop it.
  await firstExample.release();
  await expect(page.getByText(firstSentence)).toBeVisible();
  await expect(preparing).toHaveCount(0);
  await expect
    .poll(() => recorded(page, '__audioPlayed'))
    .toEqual(['audio', 'example-audio']);
  await expect(stop).toBeVisible();
  await expect(playWord).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await stop.click();
  await expect(playSentence).toBeVisible();
  expect(await recorded(page, '__audioPaused')).toContain('example-audio');

  // A sentence that arrives after its card has gone does not play.
  await field.fill('memory');
  await field.press('Enter');
  await leaveWhileTheSentenceIsPrepared(
    page,
    secondExample,
    ids.get('holiday') ?? '',
  );
});
