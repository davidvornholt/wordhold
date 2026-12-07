import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { expect } from '@playwright/test';
import { word } from '../src/features/sample-data/content/sample-models';
import { test } from './journey';
import { watchWayBack, wayBackTaken } from './way-back';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const coursePage = /\/courses\/[\w-]+$/u;
const vocabularyPage = /\/vocabulary/u;
const firstUnitHandle = /Unit 1 – Am Hafen ziehen/u;

// Escape takes a screen's way back (see screen-keys.ts) only once nothing
// else on the screen would take it: a dialog, a menu, a choice the keyboard
// is in, or a unit that is being moved.
test('Escape closes what is open before it takes the way back', async ({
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
                name: 'Unit 1 – Am Hafen',
                words: [
                  word('the harbour', 'der Hafen', 'due'),
                  word('the memory', 'die Erinnerung', 'known'),
                ],
              },
              {
                name: 'Unit 2 – Auf der Insel',
                words: [word('the island', 'die Insel', 'unmet')],
              },
            ],
            words: [],
          },
        ],
      },
    ],
  });
  await page.getByRole('link', { name: 'Englisch', exact: true }).click();
  await page.getByRole('link', { name: 'Vokabelliste' }).click();
  await expect(page).toHaveURL(vocabularyPage);

  // A word's dialog closes first; the next Escape leaves the list.
  await watchWayBack(page);
  await page.getByRole('button', { exact: true, name: 'the memory' }).click();
  const dialog = page.getByRole('dialog', { name: 'the memory' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(await wayBackTaken(page)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(coursePage);

  // A ticked box the keyboard is in keeps Escape, as does the open menu of
  // what can be done with the ticked words.
  await page.getByRole('link', { name: 'Vokabelliste' }).click();
  const box = page.getByLabel('the memory auswählen');
  await box.check();
  await watchWayBack(page);
  await box.focus();
  await page.keyboard.press('Escape');
  expect(await wayBackTaken(page)).toBe(0);
  await expect(box).toBeChecked();
  const more = page.getByRole('button', { name: 'Weitere Aktionen' });
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  expect(await wayBackTaken(page)).toBe(0);

  // A unit that is being moved is dropped where it was, and the book stays.
  await page.goBack();
  await page.getByRole('link', { name: 'Green Line 3' }).click();
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await watchWayBack(page);
  const handle = page.getByRole('button', { name: firstUnitHandle });
  await handle.focus();
  await handle.press('Space');
  await expect(handle).toHaveAttribute('aria-pressed', 'true');
  // The keyboard sensor listens for keys only from a timeout set when the
  // move starts. A timeout set now runs after that one.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)));
  await page.keyboard.press('Escape');
  await expect(handle).not.toHaveAttribute('aria-pressed', 'true');
  expect(await wayBackTaken(page)).toBe(0);
});
