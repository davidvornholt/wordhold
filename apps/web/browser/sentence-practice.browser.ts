import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import { word } from '../src/features/sample-data/content/sample-models';
import {
  expectControlEdgesAtThreeToOne,
  placeholderContrast,
} from './contrast';
import { holdServerFunction } from './course-library';
import { modelAnswers } from './fake-providers/script';
import { test } from './journey';
import { barShares, entryOf, sentenceVerdict } from './practice-sittings';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const hospital = 'Meine Schwester arbeitet in einem Krankenhaus.';
const book = 'Ich lese gerade ein spannendes Buch.';
const hospitalReference = 'My sister works in a hospital.';
const bookReference = 'I am reading an exciting book.';

const field = (page: Page) => page.getByLabel('Deine Übersetzung');
const feedback = (page: Page) => page.getByRole('status');
const next = (page: Page) =>
  page.getByRole('button', { exact: true, name: 'Weiter' });
const overrule = (page: Page) =>
  page.getByRole('button', { name: 'Als richtig werten' });
const figures = (page: Page) => page.getByRole('definition');

// The German sentence the card on screen asks to translate.
const askedSentence = async (page: Page) =>
  (await page.getByRole('heading', { level: 2 }).textContent()) ?? '';

const translate = async (page: Page, text: string) => {
  await field(page).fill(text);
  await field(page).press('Enter');
};

const expectReference = async (page: Page, reference: string) => {
  await expect(
    feedback(page).getByText('Musterlösung', { exact: true }),
  ).toBeVisible();
  await expect(
    feedback(page).getByText(reference, { exact: true }),
  ).toBeVisible();
};

// The first round: one sentence is corrected and comes back, the other is
// right in other words than the stored translation.
const firstRound: Record<string, (page: Page) => Promise<void>> = {
  [hospital]: async (page) => {
    await translate(page, 'My sister is working at a hospitel.');
    await expect(feedback(page)).toContainText('Noch nicht richtig');
    await expect(
      feedback(page).getByText('Korrigiert', { exact: true }),
    ).toBeVisible();
    await expect(
      feedback(page).getByText('My sister is working at a hospital.', {
        exact: true,
      }),
    ).toBeVisible();
    await expectReference(page, hospitalReference);
    await expect(next(page)).toBeFocused();
    expect(await scanWcag22AaViolations(page)).toEqual([]);
    await next(page).press('Enter');
  },
  [book]: async (page) => {
    await field(page).fill("I'm reading an exciting book.");
    await page.getByRole('button', { name: 'Prüfen' }).click();
    await expect(feedback(page)).toContainText('Richtig');
    await expect(
      feedback(page).getByText('Auch möglich', { exact: true }),
    ).toBeVisible();
    await expect(
      feedback(page).getByText(bookReference, { exact: true }),
    ).toBeVisible();
    await expect(overrule(page)).toHaveCount(0);
    await next(page).click();
  },
};

// The second round: one sentence is given up on, and a verdict the learner
// disagrees with is overruled.
const secondRound: Record<string, (page: Page) => Promise<void>> = {
  [hospital]: async (page) => {
    await page.getByRole('button', { name: 'Weiß ich nicht' }).click();
    await expect(feedback(page)).toContainText('Nicht gewusst');
    await expectReference(page, hospitalReference);
    await expect(next(page)).toBeFocused();
    // Giving up is the learner's own verdict; there is nothing to overrule.
    await expect(overrule(page)).toHaveCount(0);
    await next(page).click();
  },
  [book]: async (page) => {
    await translate(page, 'I read a exciting book.');
    await expect(feedback(page)).toContainText('Noch nicht richtig');
    await overrule(page).click();
  },
};

const playRound = async (
  page: Page,
  round: Record<string, (page: Page) => Promise<void>>,
) => {
  for (let sentence = 0; sentence < 2; sentence += 1) {
    await expect(
      page.getByText(`${sentence} von 2 Sätzen bearbeitet`),
    ).toBeVisible();
    await expect(field(page)).toBeFocused();
    const asked = await askedSentence(page);
    const play = round[asked];
    if (play === undefined) {
      throw new Error(`The round asked for ${asked}.`);
    }
    await play(page);
  }
  // The missed sentence comes back until it is translated correctly.
  await expect(page.getByText('Nachrunde', { exact: true })).toBeVisible();
  await expect(page.getByText('1 Satz noch einmal')).toBeVisible();
  await expect(
    page.getByText('Übersetze auf Englisch · Noch einmal'),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 2, name: hospital }),
  ).toBeVisible();
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue('');
  await translate(page, hospitalReference);
  await expect(feedback(page)).toContainText('Diesmal richtig');
};

// The next round waits for the page's reload, and a second press meanwhile
// must not start another one that replaces it.
const startTheNextRoundOnce = async (page: Page) => {
  const reload = await holdServerFunction(page, 'getSentenceSession');
  await page.getByRole('button', { name: 'Noch eine Runde' }).click();
  const preparing = page.getByRole('button', { name: 'Wird vorbereitet …' });
  await expect(preparing).toBeFocused();
  await expect(preparing).toHaveAttribute('aria-disabled', 'true');
  await expect.poll(reload.held).toBe(1);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  // Playwright waits for an aria-disabled button to be enabled before it
  // clicks, so the click is forced.
  await preparing.click({ force: true });
  await page.keyboard.press('Enter');
  await reload.release();
  await expect(page.getByText('0 von 2 Sätzen bearbeitet')).toBeVisible();
  expect(reload.calls()).toBe(1);
};

test('rounds of sentences are translated, corrected, given up on, overruled and summed up', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({
    courses: [
      {
        kind: 'language',
        name: 'Englisch',
        targetLanguage: 'en',
        practisesRelatedWords: false,
        books: [
          {
            name: 'Green Line 4',
            units: [
              {
                name: 'Unit 4',
                words: [
                  word('the sister', 'Schwester', 'due', {
                    example: { target: hospitalReference, native: hospital },
                  }),
                  word('to read', 'lesen', 'due', {
                    example: { target: bookReference, native: book },
                  }),
                  word('the kitchen', 'die Küche', 'due', {
                    example: {
                      target: 'The kitchen is small.',
                      native: 'Die Küche ist klein.',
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
  // An example without its German side, which nobody can translate back.
  const kitchen = await database(entryOf(member.userId, 'the kitchen'));
  await database(
    Effect.gen(function* () {
      const sql = yield* Database;
      yield* sql`update entry_examples set native_text = null
        where entry_id = ${kitchen.entryId}`;
    }),
  );
  await modelAnswers(
    'hospitel',
    sentenceVerdict({
      spelledCorrectly: false,
      correction: 'My sister is working at a hospital.',
      explanation: 'Hospital schreibt man mit a.',
    }),
  );
  await modelAnswers("I'm reading an exciting book.", sentenceVerdict());
  await modelAnswers(
    'I read a exciting book.',
    sentenceVerdict({
      grammatical: false,
      correction: 'I am reading an exciting book.',
      explanation: 'Vor einem Vokal steht an.',
    }),
  );

  await page.getByRole('link', { name: 'Englisch' }).click();
  await page.getByRole('link', { name: 'Green Line 4' }).click();
  await page.getByRole('link', { name: 'Unit 4' }).click();
  await page.getByRole('link', { name: 'Sätze übersetzen' }).click();

  // The sentence without a German side has left the round.
  await expect(page.getByText('0 von 2 Sätzen bearbeitet')).toBeVisible();
  await expect(page.getByText('Übersetze auf Englisch')).toBeVisible();
  await expect(field(page)).toHaveAttribute('lang', 'en');
  const asked = await askedSentence(page);
  await expect(field(page)).toHaveAccessibleDescription(
    `${asked} Verwende das Wort für „${asked === hospital ? 'Schwester' : 'lesen'}“.`,
  );
  // The hint in an empty field is read like body text, in either theme.
  expect(await placeholderContrast(field(page))).toBeGreaterThanOrEqual(4.5);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await placeholderContrast(field(page))).toBeGreaterThanOrEqual(4.5);
  await page.emulateMedia({ colorScheme: null });
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  await playRound(page, firstRound);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await next(page).click();
  const summary = page.getByRole('heading', {
    level: 2,
    name: 'Runde beendet',
  });
  await expect(summary).toBeFocused();
  await expect(page.getByText('2 Sätze', { exact: true })).toBeVisible();
  // "Auf Anhieb richtig" and "Nach Fehlern richtig", in that order, and the
  // same as a bar: half solid, half broken.
  await expect(figures(page)).toHaveText(['1', '1']);
  expect(await barShares(page)).toEqual({ done: 1, again: 1, open: 0 });
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  await startTheNextRoundOnce(page);
  await playRound(page, secondRound);
  await next(page).click();
  await expect(summary).toBeFocused();
  // The overruled sentence counts as right at once.
  await expect(figures(page)).toHaveText(['1', '1']);
});
