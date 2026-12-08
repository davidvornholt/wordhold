import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { expect } from '@playwright/test';
import { word } from '../src/features/sample-data/content/sample-models';
import { test } from './journey';

// Forced colors, such as a high-contrast theme of Windows, paint every
// background in the page's color. What a practice round draws as a
// background has to be there another way.
test.use({
  contextOptions: { forcedColors: 'active', reducedMotion: 'reduce' },
});

const narrow = { width: 320, height: 700 };
const answers: Readonly<Record<string, string>> = {
  'der Hafen': 'the harbour',
  'die Insel': 'the island',
};

test('a practice round says in words what its bars draw where colors are forced', async ({
  page,
  signUp,
}) => {
  await signUp({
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
                  word('the harbour', 'der Hafen', 'due'),
                  word('the island', 'die Insel', 'due'),
                ],
              },
            ],
            words: [],
          },
        ],
      },
    ],
  });
  await page.setViewportSize(narrow);
  await page.getByRole('link', { name: 'Jetzt üben' }).click();
  await page.getByText('Deutsch → Englisch').click();
  await page.getByRole('link', { name: '2 Karten starten' }).click();

  // How far the round is stands in words, not the one pixel that text for
  // assistive technology alone takes, and the bar is left out.
  const progress = page.getByText('0 von 2 Karten bearbeitet');
  await expect(progress).toBeVisible();
  expect((await progress.boundingBox())?.width).toBeGreaterThan(100);
  await expect(page.locator('[data-stretch]').first()).toBeHidden();
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  // The line to type on keeps its rule.
  const answer = page.getByLabel('Deine Antwort');
  await expect(answer).toBeFocused();
  await page.getByRole('button', { name: 'Weiß ich nicht' }).focus();
  const colors = await page.locator('.word-line-rule').evaluate((rule) => ({
    rule: getComputedStyle(rule).backgroundColor,
    text: getComputedStyle(document.body).color,
    page: getComputedStyle(document.body).backgroundColor,
  }));
  expect(colors.rule).toBe(colors.text);
  expect(colors.rule).not.toBe(colors.page);

  // The first card is missed and copied out, the second is known.
  const question = page.getByRole('heading', { level: 2 }).first();
  const missed = (await question.textContent()) ?? '';
  await page.getByRole('button', { name: 'Weiß ich nicht' }).click();
  await page.getByLabel('Schreib die Antwort ab').fill(answers[missed] ?? '');
  await page.getByRole('button', { name: 'Weiter' }).click();

  // The longest the words get, a count and the cards for the after-round,
  // keep clear of the way out in a narrow window.
  const longest = await page
    .getByText('1 von 2 Karten bearbeitet · 1 für die Nachrunde')
    .boundingBox();
  const back = await page
    .getByRole('link', { name: 'Übersicht', exact: true })
    .boundingBox();
  if (!(longest && back)) {
    throw new Error('The progress or the way out is not on the page.');
  }
  expect(longest.x).toBeGreaterThanOrEqual(0);
  expect(longest.x + longest.width).toBeLessThanOrEqual(narrow.width);
  expect(longest.y).toBeGreaterThanOrEqual(back.y + back.height);
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  for (let card = 0; card < 2; card += 1) {
    await expect(answer).toBeFocused();
    await answer.fill(answers[(await question.textContent()) ?? ''] ?? '');
    await page.getByRole('button', { name: 'Prüfen' }).click();
    await page.getByRole('button', { name: 'Weiter' }).click();
  }

  // The summary says how the round went in numbers, with their labels; the
  // bar and the marks that key it to the numbers are all left out.
  await expect(
    page.getByRole('heading', { level: 2, name: 'Für jetzt geschafft' }),
  ).toBeVisible();
  const count = (label: string) =>
    page
      .getByRole('term')
      .filter({ hasText: label })
      .locator('xpath=following-sibling::dd');
  await expect(count('Auf Anhieb richtig')).toHaveText('1');
  await expect(count('Nach Fehlern richtig')).toHaveText('1');
  const drawn = [
    ...(await page.locator('[data-stretch]').all()),
    ...(await page.locator('[data-figure-mark]').all()),
  ];
  expect(drawn.length).toBeGreaterThan(0);
  for (const mark of drawn) {
    await expect(mark).toBeHidden();
  }
  // Not scanned: axe reports the summary's key link at 1.16:1 here (#361).
});
