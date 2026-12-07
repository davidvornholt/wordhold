import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { test } from './journey';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// Verses from the Luther Bible of 1912, which is in the public domain.
const verse =
  'Also hat Gott die Welt geliebt, daß er seinen eingeborenen Sohn gab, auf daß alle, die an ihn glauben, nicht verloren werden, sondern das ewige Leben haben.';
const psalm =
  'Der HERR ist mein Hirte; mir wird nichts mangeln.\nEr weidet mich auf einer grünen Aue und führet mich zum frischen Wasser.';
const slippedPsalm = psalm.replace('Hirte', 'Hirde');
const slippedVerse = verse.replace('geliebt', 'gelibt');
// Two mistakes and a typo in 27 words: still known, though not well.
const nearlyRecited =
  'Also hat Gott die Welt geliebt, dass er seinen eingebornen Sohn gab, auf dass alle, die an ihn glauben, nicht verloren gehen, sondern das Leben haben.';

// The overview lists collections apart from subjects.
const openCollection = async (page: Page) => {
  const collections = page
    .getByRole('heading', { level: 2, name: 'Sammlungen' })
    .locator('xpath=following-sibling::ul[1]');
  await expect(collections).toContainText('Bibelverse');
  await expect(collections).not.toContainText('Chemie');
  await page.getByRole('link', { exact: true, name: 'Bibelverse' }).click();
  await expect(
    page.getByRole('button', { exact: true, name: 'Psalm 23,1–2' }),
  ).toBeVisible();
};

// A text recited with too many mistakes is copied word for word, and a
// slipped copy is kept.
const reciteWithTooManyMistakes = async (page: Page) => {
  await page.getByRole('link', { name: '1 Karte üben' }).click();
  await expect(page.getByText('Schreib den Text auswendig')).toBeVisible();
  const answer = page.getByLabel('Deine Antwort');
  await expect(answer).toBeFocused();
  await expect(answer).toHaveAttribute('placeholder', 'Dein Text');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await answer.fill('Der HERR ist mein Hirte');
  await answer.press('Enter');
  await expect(page.getByText('Noch nicht sicher')).toBeVisible();
  await expect(
    page.getByText('17 Fehler bei 22 Wörtern. Erlaubt sind 2 Fehler.'),
  ).toBeVisible();
  await expect(page.locator('ins').first()).toHaveText('Fehlt: mir');
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  const retype = page.getByLabel('Schreib die Antwort ab');
  await expect(retype).toBeFocused();
  await retype.fill(slippedPsalm);
  await retype.press('Enter');
  await expect(
    page.getByText('Noch nicht ganz: Das 5. Wort ist „Hirte“, nicht „Hirde“.'),
  ).toBeVisible();
  await expect(retype).toHaveValue(slippedPsalm);
  await retype.fill(psalm);
  await retype.press('Enter');
  await expect(retype).toHaveCount(0);
};

// The learning pass shows a text to copy and keeps a slipped copy.
const learnText = async (page: Page) => {
  await page.goto('/');
  await page.getByRole('link', { exact: true, name: 'Bibelverse' }).click();
  await page.getByRole('link', { name: '1 Text kennenlernen' }).click();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Johannes 3,16' }),
  ).toBeVisible();
  await expect(page.getByText('0 von 1 Text kennengelernt')).toBeVisible();
  const copy = page.getByLabel('Schreib den Text ab');
  await expect(copy).toBeFocused();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await copy.fill(slippedVerse);
  await copy.press('Enter');
  await expect(
    page.getByText(
      'Noch nicht ganz: Das 6. Wort ist „geliebt“, nicht „gelibt“.',
    ),
  ).toBeVisible();
  await expect(copy).toHaveValue(slippedVerse);
  await copy.fill(verse);
  await copy.press('Enter');
  await expect(
    page.getByRole('heading', { name: '1 Text kennengelernt' }),
  ).toBeVisible();
};

// A nearly recited text marks each mistake in place.
const reciteNearly = async (page: Page) => {
  await page.getByRole('link', { name: 'Jetzt üben' }).click();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Johannes 3,16' }),
  ).toBeVisible();
  const answer = page.getByLabel('Deine Antwort');
  await answer.fill(nearlyRecited);
  await answer.press('Enter');
  await expect(page.getByText('Fast richtig')).toBeVisible();
  await expect(
    page.getByText(
      '2 Fehler und 1 Tippfehler bei 27 Wörtern. Erlaubt sind 2 Fehler.',
    ),
  ).toBeVisible();
  await expect(page.locator('del')).toHaveText(['Geschrieben: gehen']);
  await expect(page.locator('ins')).toHaveText([
    'Richtig: werden',
    'Fehlt: ewige',
  ]);
  await expect(
    page.getByText('eingeborenen (vertippt als eingebornen)'),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

test('a text is recited from memory, copied after mistakes and learned', async ({
  page,
  signUp,
}) => {
  await signUp({
    courses: [
      {
        kind: 'terms',
        name: 'Chemie',
        terms: [
          {
            term: 'Base',
            definition: 'Ein Stoff, der Protonen aufnimmt.',
            keyPoints: ['nimmt Protonen auf'],
            progress: 'known',
          },
        ],
      },
      {
        kind: 'texts',
        name: 'Bibelverse',
        texts: [
          { title: 'Psalm 23,1–2', text: psalm, progress: 'due' },
          { title: 'Johannes 3,16', text: verse, progress: 'unmet' },
        ],
      },
    ],
  });
  await openCollection(page);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await reciteWithTooManyMistakes(page);
  await learnText(page);
  await reciteNearly(page);
});
