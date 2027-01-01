import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { mobileDeviceTag } from '@davidvornholt/browser-testing/playwright-config';
import { expect, type Page } from '@playwright/test';
import { word } from '../src/features/sample-data/content/sample-models';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { test } from './journey';
import {
  dropServerCalls,
  englishCourse,
  introducedCards,
  learnDirectionLink,
  openUnit,
  unitName,
} from './new-vocabulary';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const toTarget = 'Deutsch → Englisch';
const toNative = 'Englisch → Deutsch';
// The learning pass saves a met word with its card's id; nothing else on its
// screen sends one.
const introduction = (body: string) => body.includes('"cardId"');

const memory = word('memory', 'die Erinnerung', 'unmet', {
  example: {
    target: 'This memory still makes me smile.',
    native: 'Diese Erinnerung bringt mich noch immer zum Lächeln.',
  },
});
const holiday = word('holiday', 'die Ferien', 'unmet', {
  example: {
    target: 'We spend the holidays by the sea.',
    native: 'Wir verbringen die Ferien am Meer.',
  },
});

// The first card of the pass: the word to copy stands on the line until
// typing starts, and the example sentence, which shows the word, is covered
// while it is written, in place: the room it takes and the key over it stay
// where they are.
const firstCardHidesTheWordWhileItIsWritten = async (page: Page) => {
  const field = page.getByLabel('Schreib die Antwort');
  const advance = page.getByRole('button', { name: 'Weiter' });
  const progress = page.getByText('von 2 Vokabeln kennengelernt');
  const prompt = page.getByRole('heading', {
    level: 2,
    name: 'die Erinnerung',
  });
  const sentence = page.getByText('This memory still makes me smile.');
  const translation = page.getByText(
    'Diese Erinnerung bringt mich noch immer zum Lächeln.',
  );
  const cover = page.getByText(
    'Beispielsatz ausgeblendet, solange du schreibst.',
  );
  await expect(progress).toHaveText(
    `0 von 2 Vokabeln kennengelernt · ${toTarget}`,
  );
  await expect(field).toBeFocused();
  await expect(sentence).toBeVisible();
  await expect(translation).toBeVisible();
  await expect(cover).toBeHidden();
  await expect(field).toHaveAccessibleDescription(
    'die Erinnerung Vorlage: memory',
  );
  await expect(field).toHaveAttribute('placeholder', 'memory');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  const answerHint = page.locator('span.sr-only', {
    has: page.locator('[lang="en"]', { hasText: 'memory' }),
  });
  await expect(answerHint).toHaveText('Vorlage: memory');
  await expect(answerHint).not.toHaveAttribute('lang');
  const promptId = (await prompt.getAttribute('id')) ?? 'missing-prompt';
  await expect(field).toHaveAttribute(
    'aria-describedby',
    `${promptId} ${(await answerHint.getAttribute('id')) ?? 'missing-hint'}`,
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  // The sentence shows the word, so it is covered while the word is written,
  // in place: the room it takes and the key over it stay where they are.
  const room = cover.locator('xpath=..');
  const keyPlace = await advance.boundingBox();
  const sentencePlace = await room.boundingBox();
  expect(sentencePlace?.height).toBeGreaterThan(0);
  await field.fill('mem');
  await expect(sentence).toBeHidden();
  await expect(translation).toBeHidden();
  await expect(cover).toBeVisible();
  expect(await advance.boundingBox()).toEqual(keyPlace);
  expect(await room.boundingBox()).toEqual(sentencePlace);
  await expect(field).toHaveAttribute('aria-describedby', promptId);
  await expect(answerHint).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

// Nothing in the learning pass is graded, but it decides which cards the
// scheduler may ask about, so a card counts as met only once it has been
// written correctly. On a phone the key stands above the sentence, so the
// sentence's own place shows whether covering it moved anything.
test(
  'a unit’s new words are learned from memory, one direction after the other',
  {
    tag: mobileDeviceTag,
  },
  async ({ page, signUp, database }) => {
    const { userId } = await signUp({
      courses: [englishCourse({ [unitName]: [memory, holiday] })],
    });
    await openUnit(page);
    await learnDirectionLink(page, toTarget, '2 Vokabeln kennenlernen').click();

    await firstCardHidesTheWordWhileItIsWritten(page);
    const field = page.getByLabel('Schreib die Antwort');
    const advance = page.getByRole('button', { name: 'Weiter' });
    const progress = page.getByText('von 2 Vokabeln kennengelernt');
    const sentence = page.getByText('This memory still makes me smile.');
    const cover = page.getByText(
      'Beispielsatz ausgeblendet, solange du schreibst.',
    );

    // A copy that does not match asks again, with everything in sight, and
    // records nothing.
    await field.fill('memori');
    await field.press('Enter');
    await expect(
      page.getByText('Noch nicht ganz. Schreib die Vokabel genau so ab.'),
    ).toBeVisible();
    await expect(sentence).toBeVisible();
    await expect(cover).toBeHidden();
    await expect(field).toHaveValue('');
    await expect(field).toBeFocused();
    await expect(advance).toBeDisabled();
    await expect(progress).toHaveText(
      `0 von 2 Vokabeln kennengelernt · ${toTarget}`,
    );
    expect(await database(introducedCards(userId))).toBe(0);

    await field.fill('memory');
    await field.press('Enter');
    await expect(progress).toHaveText(
      `1 von 2 Vokabeln kennengelernt · ${toTarget}`,
    );
    await expect(field).toBeFocused();
    await expect(field).toHaveAccessibleDescription(
      'die Ferien Vorlage: holiday',
    );
    await expect(field).toHaveAttribute('placeholder', 'holiday');
    expect(await database(introducedCards(userId))).toBe(1);

    await field.fill('holiday');
    await field.press('Enter');
    await expect(
      page.getByRole('heading', {
        level: 2,
        name: `2 Vokabeln für ${toTarget} kennengelernt`,
      }),
    ).toBeFocused();
    expect(await database(introducedCards(userId))).toBe(2);
    await expect(page.getByRole('link', { name: 'Jetzt üben' })).toBeVisible();
    expect(await scanWcag22AaViolations(page)).toEqual([]);

    // The other direction is learned next, with the English word as prompt.
    await page
      .getByRole('link', { name: `2 Vokabeln kennenlernen · ${toNative}` })
      .click();
    await expect(
      page.getByRole('heading', { level: 2, name: 'memory' }),
    ).toHaveAttribute('lang', 'en');
    await expect(
      page.getByText(`0 von 2 Vokabeln kennengelernt · ${toNative}`),
    ).toBeVisible();
    await expect(field).toBeFocused();
    expect(await scanWcag22AaViolations(page)).toEqual([]);
    await expectControlEdgesAtThreeToOne(page);
    await field.fill('die Erinnerung');
    await field.press('Enter');
    await expect(
      page.getByText(`1 von 2 Vokabeln kennengelernt · ${toNative}`),
    ).toBeVisible();
    expect(await database(introducedCards(userId))).toBe(3);
  },
);

test('a word that could not be saved is announced and saved on the next try', async ({
  page,
  signUp,
  database,
}) => {
  const { userId } = await signUp({
    courses: [englishCourse({ [unitName]: [memory, holiday] })],
  });
  await openUnit(page);
  await learnDirectionLink(page, toTarget, '2 Vokabeln kennenlernen').click();
  const field = page.getByLabel('Schreib die Antwort');
  const advance = page.getByRole('button', { name: 'Weiter' });
  const failure = page.getByRole('alert');
  const drops = await dropServerCalls(page, introduction, 1);

  await field.fill('memory');
  await advance.click();
  await expect(failure).toHaveText(
    'Die Vokabel wurde nicht gespeichert. Versuch es noch einmal.',
  );
  await expect(page.getByText('0 von 2 Vokabeln kennengelernt')).toBeVisible();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('memory');
  expect(await database(introducedCards(userId))).toBe(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  // Enter tries the same word again.
  await field.press('Enter');
  await expect(page.getByText('1 von 2 Vokabeln kennengelernt')).toBeVisible();
  await expect(failure).toHaveCount(0);
  await expect(field).toBeFocused();
  expect(await database(introducedCards(userId))).toBe(1);

  // A correction clears the failure before it is checked.
  drops.dropAgain(1);
  await field.fill('holiday');
  await advance.click();
  await expect(failure).toBeVisible();
  await field.fill('holyday');
  await expect(failure).toHaveCount(0);
  await advance.click();
  await expect(
    page.getByText('Noch nicht ganz. Schreib die Vokabel genau so ab.'),
  ).toBeVisible();
  await expect(failure).toHaveCount(0);
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('');
  expect(await database(introducedCards(userId))).toBe(1);

  await field.fill('holiday');
  await advance.click();
  await expect(page.getByText('2 von 2 Vokabeln kennengelernt')).toBeVisible();
  expect(await database(introducedCards(userId))).toBe(2);
});

// A section holds twenty words, so a unit with more offers the next twenty
// once the first are met.
test('a full learning section offers at most twenty more words', async ({
  page,
  signUp,
}) => {
  const words = Array.from({ length: 41 }, (_, index) =>
    word(`zebu ${index + 1}`, `Zebu ${index + 1}`, 'unmet'),
  );
  await signUp({ courses: [englishCourse({ [unitName]: words })] });
  await openUnit(page);
  await learnDirectionLink(page, toTarget, '20 Vokabeln kennenlernen').click();
  const field = page.getByLabel('Schreib die Antwort');
  for (let met = 1; met <= 20; met += 1) {
    await expect(
      page.getByRole('heading', { level: 2, name: `Zebu ${met}` }),
    ).toBeVisible();
    await field.fill(`zebu ${met}`);
    await field.press('Enter');
  }
  await expect(
    page.getByRole('heading', {
      level: 2,
      name: `20 Vokabeln für ${toTarget} kennengelernt`,
    }),
  ).toBeFocused();
  const continueLearning = page.getByRole('button', {
    name: 'Weitere 20 Vokabeln kennenlernen',
  });
  await expect(continueLearning).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  await continueLearning.click();
  await expect(
    page.getByText(`0 von 20 Vokabeln kennengelernt · ${toTarget}`),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Zebu 21' }),
  ).toBeVisible();
});
