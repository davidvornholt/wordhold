import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { mobileDeviceTag } from '@davidvornholt/browser-testing/playwright-config';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page, type Route } from '@playwright/test';
import {
  type SampleCourse,
  type SampleWord,
  word,
} from '../src/features/sample-data/content/sample-models';
import { modelAnswers, modelFails } from './fake-providers/script';
import { test } from './journey';
import {
  askedWord,
  entryOf,
  misspelled,
  pausedAudio,
  playedAudio,
  recordAudio,
} from './practice-sittings';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const toEnglish = /Deutsch → Englisch/u;
const pitfallNote = 'Das c hört man nicht, wie in adolescence.';
const pitfallCover = 'Ausgeblendet, solange du schreibst.';
const pitfallDescription = /Richtig.*adolescent, achte auf sc.*Das c hört/u;

const englishCourse = (words: ReadonlyArray<SampleWord>): SampleCourse => ({
  kind: 'language',
  name: 'Englisch',
  targetLanguage: 'en',
  practisesRelatedWords: false,
  books: [
    {
      name: 'Green Line 4',
      units: [{ name: 'Unit 3', words }],
      words: [],
    },
  ],
});

const withExample = (
  target: string,
  native: string,
  example: string,
  translation: string,
) =>
  word(target, native, 'due', {
    example: { target: example, native: translation },
  });

const startTranslatingIntoEnglish = async (page: Page, cards: number) => {
  await page.getByRole('link', { name: `${cards * 2} Karten üben` }).click();
  await page.getByRole('radio', { name: toEnglish }).check();
  await page.getByRole('link', { name: `${cards} Karten starten` }).click();
  await expect(page.getByLabel('Deine Antwort')).toBeFocused();
};

const answerWith = async (page: Page, text: string) => {
  const answer = page.getByLabel('Deine Antwort');
  await answer.fill(text);
  await answer.press('Enter');
};

const next = (page: Page) =>
  page.getByRole('button', { exact: true, name: 'Weiter' });

const sentenceAudio = (entryId: string) =>
  `/api/entries/${entryId}/example-audio`;

// What the learner hears and reads about each word once it is judged.
const judgedCards = (page: Page, sentenceOf: (word: string) => string) => {
  const stop = page.getByRole('button', { name: 'Audio stoppen' });
  return {
    // The sentence waits for the verdict, and then plays at once.
    'der Leuchtturm': async () => {
      const sentence = page.getByText('The lighthouse still shines at night.');
      await expect(sentence).toHaveCount(0);
      expect(await playedAudio(page)).not.toContain(
        sentenceOf('the lighthouse'),
      );
      await answerWith(page, 'the lighthouse');
      await expect(sentence).toBeVisible();
      await expect(
        page.getByText('Der Leuchtturm leuchtet nachts noch immer.'),
      ).toBeVisible();
      await expect
        .poll(async () => (await playedAudio(page)).at(-1))
        .toBe(sentenceOf('the lighthouse'));
      expect(await scanWcag22AaViolations(page)).toEqual([]);
      await stop.click();
      await expect(stop).toHaveCount(0);
      expect((await pausedAudio(page)).at(-1)).toBe(
        sentenceOf('the lighthouse'),
      );
      await next(page).click();
    },
    // An answer the judge could not grade neither reveals nor plays it.
    'die Insel': async () => {
      await answerWith(page, 'islnd');
      await expect(
        page.getByText('Der KI-Prüfer ist gerade nicht erreichbar'),
      ).toBeVisible();
      await expect(
        page.getByText('The island has one small harbour.'),
      ).toHaveCount(0);
      expect(await playedAudio(page)).not.toContain(sentenceOf('the island'));
      await next(page).click();
    },
    // A missed word plays its sentence too, and stopping it leaves the keys
    // where they were.
    'die Klippe': async () => {
      await answerWith(page, 'clif');
      const countAsCorrect = page.getByRole('button', {
        name: 'Als richtig werten',
      });
      await expect(stop).toBeVisible();
      // Measure with the web font in place, or a late font swap would look
      // like a shift. Document coordinates: the click may scroll the phone
      // viewport by a pixel, which is not a layout shift.
      await page.evaluate(() => document.fonts.ready);
      const documentBox = () =>
        countAsCorrect.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return {
            x: rect.x + window.scrollX,
            y: rect.y + window.scrollY,
            width: rect.width,
            height: rect.height,
          };
        });
      const before = await documentBox();
      await stop.click();
      await expect(stop).toHaveCount(0);
      expect(await documentBox()).toEqual(before);
      const retype = page.getByLabel('Schreib die Antwort ab');
      await retype.fill('the cliff');
      await retype.press('Enter');
    },
    // The spelling pitfall waits for the verdict and stands under the key,
    // which reads it out after the verdict.
    'der/die Jugendliche': async () => {
      await expect(page.getByText(pitfallNote)).toHaveCount(0);
      await answerWith(page, 'adolescent');
      await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
      await expect(page.getByText(pitfallNote)).toBeVisible();
      await expect(page.locator('mark')).toHaveText('sc');
      await expect(next(page)).toHaveAccessibleDescription(pitfallDescription);
      expect(await scanWcag22AaViolations(page)).toEqual([]);
      await next(page).click();
    },
  } as Record<string, () => Promise<void>>;
};

// Whether stopping the sound moves the keys depends on the layout, which
// differs on a phone.
test('a judged answer reveals and plays the example sentence and names the spelling pitfall', {
  tag: mobileDeviceTag,
}, async ({ page, signUp, database }) => {
  await page.addInitScript(recordAudio);
  const member = await signUp({
    courses: [
      englishCourse([
        withExample(
          'the lighthouse',
          'der Leuchtturm',
          'The lighthouse still shines at night.',
          'Der Leuchtturm leuchtet nachts noch immer.',
        ),
        withExample(
          'the island',
          'die Insel',
          'The island has one small harbour.',
          'Die Insel hat einen kleinen Hafen.',
        ),
        withExample(
          'the cliff',
          'die Klippe',
          'The cliff drops into the sea.',
          'Die Klippe fällt ins Meer ab.',
        ),
        word('adolescent', 'der/die Jugendliche', 'due', {
          pitfall: { tricky: 'sc', note: pitfallNote },
        }),
      ]),
    ],
  });
  const entries = new Map<string, string>();
  for (const target of ['the lighthouse', 'the island']) {
    entries.set(
      target,
      (await database(entryOf(member.userId, target))).entryId,
    );
  }
  await modelFails('islnd');
  await modelAnswers('clif', misspelled('Am Ende fehlt ein f.'));
  const cards = judgedCards(page, (target) =>
    sentenceAudio(entries.get(target) ?? target),
  );
  await startTranslatingIntoEnglish(page, 4);
  for (let card = 1; card <= 4; card += 1) {
    await expect(
      page.getByText(`${card - 1} von 4 Karten bearbeitet`),
    ).toBeVisible();
    const asked = await askedWord(page);
    const practise = cards[asked];
    if (practise === undefined) {
      throw new Error(`The sitting asked for ${asked}.`);
    }
    await practise();
  }
  // The missed word comes back once more.
  await expect(page.getByText('Nachrunde', { exact: true })).toBeVisible();
  await answerWith(page, 'the cliff');
  await next(page).click();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Für jetzt geschafft' }),
  ).toBeFocused();
});

// Holds the server calls that name any of the entries until the returned
// function is called; calls after that go through.
const holdUntilReleased = async (
  page: Page,
  entryIds: ReadonlyArray<string>,
) => {
  const held: Array<Route> = [];
  let holding = true;
  await page.route('**/_serverFn/**', async (route) => {
    const body = route.request().postData() ?? '';
    if (holding && entryIds.some((entryId) => body.includes(entryId))) {
      held.push(route);
      return;
    }
    await route.fallback();
  });
  return async () => {
    holding = false;
    for (const route of held.splice(0)) {
      await route.continue();
    }
  };
};

test('a card moves on while its example sentence is prepared, a sentence prepared too late never plays, and a new word shows its spelling pitfall', async ({
  page,
  signUp,
  database,
}) => {
  await page.addInitScript(recordAudio);
  const { userId } = await signUp({
    courses: [
      englishCourse([
        withExample(
          'the tide',
          'die Gezeiten',
          'The tide turns twice a day.',
          'Die Gezeiten wechseln zweimal am Tag.',
        ),
        withExample(
          'the shore',
          'das Ufer',
          'We walked along the shore.',
          'Wir gingen am Ufer entlang.',
        ),
        word('adolescent', 'der/die Jugendliche', 'unmet', {
          pitfall: { tricky: 'sc', note: pitfallNote },
        }),
      ]),
    ],
  });
  // Preparing the sentences is held until the learner has left the sitting,
  // as a slow provider would hold it, however long the cards stay open.
  const sentenceEntries = [
    (await database(entryOf(userId, 'the tide'))).entryId,
    (await database(entryOf(userId, 'the shore'))).entryId,
  ];
  const releasePreparation = await holdUntilReleased(page, sentenceEntries);
  const prepared = (sentenceText: string) =>
    page.waitForResponse(
      async (response) =>
        response.url().includes('/_serverFn/') &&
        (await response.text()).includes(sentenceText),
      { timeout: 15_000 },
    );
  const tidePrepared = prepared('The tide turns twice a day.');
  const shorePrepared = prepared('We walked along the shore.');
  const preparing = page.getByText('Beispielsatz wird vorbereitet …');
  const answers: Record<string, string> = {
    'die Gezeiten': 'the tide',
    'das Ufer': 'the shore',
  };
  await startTranslatingIntoEnglish(page, 2);

  // The verdict is there, so the card does not wait for the sentence.
  const first = await askedWord(page);
  await answerWith(page, answers[first] ?? '');
  await expect(preparing).toBeVisible();
  await expect(next(page)).toBeFocused();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await next(page).press('Enter');
  await expect(
    page.getByRole('heading', { level: 2, name: first }),
  ).toHaveCount(0);

  // Leaving the sitting while the sentence is prepared leaves it silent.
  await answerWith(page, answers[await askedWord(page)] ?? '');
  await expect(preparing).toBeVisible();
  await page.getByRole('link', { exact: true, name: 'Übersicht' }).click();
  await expect(page.getByText('Angemeldet als Lena')).toBeVisible();
  await releasePreparation();
  await Promise.all([tidePrepared, shorePrepared]);
  expect(await playedAudio(page)).toEqual([]);

  // A new word's spelling pitfall shows while it is learned, and typing
  // covers it in place, so the field stays put; a miss shows it again.
  await page.getByRole('link', { name: 'Englisch' }).click();
  await page.getByRole('link', { name: 'Green Line 4' }).click();
  await page.getByRole('link', { name: 'Unit 3' }).click();
  await page
    .getByRole('listitem')
    .filter({ hasText: toEnglish })
    .getByRole('link', { name: '1 Vokabel kennenlernen' })
    .click();
  await expect(
    page.getByRole('heading', { level: 2, name: 'der/die Jugendliche' }),
  ).toBeVisible();
  await expect(page.getByText(pitfallNote)).toBeVisible();
  await expect(page.locator('mark')).toHaveText('sc');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  const answer = page.getByLabel('Schreib die Antwort', { exact: true });
  const fieldTop = (await answer.boundingBox())?.y;
  await answer.fill('adole');
  await expect(page.getByText(pitfallNote)).toBeHidden();
  await expect(page.getByText(pitfallCover)).toBeVisible();
  expect((await answer.boundingBox())?.y).toBe(fieldTop);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await answer.fill('adolesent');
  await answer.press('Enter');
  await expect(
    page.getByText('Noch nicht ganz. Schreib die Vokabel genau so ab.'),
  ).toBeVisible();
  await expect(page.getByText(pitfallNote)).toBeVisible();
  await expect(page.getByText(pitfallCover)).toBeHidden();
});
