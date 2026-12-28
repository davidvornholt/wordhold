import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { failOnPageErrors } from '@davidvornholt/browser-testing/page-errors';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { word } from '../src/features/sample-data/content/sample-models';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { openCourse, routeServerFunction } from './course-library';
import { test } from './journey';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const reverseDirectionPattern = /Englisch → Deutsch/u;
const startPattern = /Karten starten$/u;
const reverseSessionPattern = /direction=to_native/u;
const relatedWordsDescription =
  'Du siehst eine Vokabel auf Englisch und schreibst ein Synonym oder ein Gegenteil dazu. Nur Vokabeln, zu denen du Synonyme oder Gegenteile gespeichert hast, bekommen diese Karten. Sie werden ohne eigenes Kennenlernen abgefragt, sobald du die Vokabel kennengelernt hast. Ausgeschaltet kommen sie nur in Tests und freien Übungen dran.';
const failedSave =
  'Speichern fehlgeschlagen. Die Änderung wurde zurückgenommen – versuche es noch einmal.';

const toTarget = (page: Page) => page.getByLabel('Deutsch → Englisch');
const toNative = (page: Page) => page.getByLabel('Englisch → Deutsch');
const relatedWords = (page: Page) => page.getByLabel('Synonyme und Gegenteile');
const saveStatus = (page: Page) =>
  page.getByRole('status', { name: 'Speicherstatus' });
const directions = (page: Page) =>
  page.getByRole('group', { name: 'Abfragerichtungen' });

// The practice picker remembers the direction chosen last time.
const thePickerRemembersTheDirection = async (page: Page) => {
  await page.getByRole('link', { name: '4 Karten üben' }).click();
  const reverse = page.getByRole('radio', { name: reverseDirectionPattern });
  await reverse.check();
  await page.getByRole('link', { name: startPattern }).click();
  await expect(page).toHaveURL(reverseSessionPattern);
  await page.goBack();
  await expect(reverse).toBeChecked();
  await page.goBack();
};

// A direction change is saved, but the last translation direction stays
// on: a course without one would schedule nothing and offer nothing.
// Synonyms and antonyms switch together and never stand alone.
const directionsAreSaved = async (page: Page) => {
  await page.getByRole('link', { name: 'Einstellungen' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Englisch: Einstellungen' }),
  ).toBeVisible();
  await expect(relatedWords(page)).toHaveAccessibleDescription(
    relatedWordsDescription,
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  await toNative(page).uncheck();
  await expect(saveStatus(page)).toHaveText('Gespeichert.');
  await expect(toNative(page)).not.toBeChecked();
  // Deliberately a click and not `uncheck()`: the point is that the box does
  // not come off, which `uncheck()` would report as a failure of its own.
  await toTarget(page).click();
  await expect(saveStatus(page)).toHaveText(
    'Eine Übersetzungsrichtung bleibt immer an.',
  );
  await expect(toTarget(page)).toBeChecked();
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  await relatedWords(page).uncheck();
  await expect(saveStatus(page)).toHaveText('Gespeichert.');
  await page.reload();
  await expect(relatedWords(page)).not.toBeChecked();
  await expect(toNative(page)).not.toBeChecked();
  await relatedWords(page).check();
  await expect(saveStatus(page)).toHaveText('Gespeichert.');
  await expect(relatedWords(page)).toBeChecked();
};

// While a save is on its way, the directions cannot change again, so a
// second change cannot overtake it.
const aPendingSaveBlocksTheNext = async (page: Page) => {
  let calls = 0;
  let release: () => void = () => undefined;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await routeServerFunction(page, 'setCourseDirections', async (route) => {
    calls += 1;
    await released;
    await route.continue();
  });
  await toNative(page).check();
  await expect(directions(page)).toHaveAttribute('aria-busy', 'true');
  await expect(toTarget(page)).toBeDisabled();
  await expect(toNative(page)).toBeDisabled();
  await expect(saveStatus(page)).toHaveText('Wird gespeichert …');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await toTarget(page).evaluate((input: HTMLInputElement) => input.click());
  release();
  await expect(saveStatus(page)).toHaveText('Gespeichert.');
  await expect(directions(page)).toHaveAttribute('aria-busy', 'false');
  await expect(toTarget(page)).toBeEnabled();
  await expect(toTarget(page)).toBeChecked();
  await expect(toNative(page)).toBeChecked();
  await expect(toNative(page)).toBeFocused();
  expect(calls).toBe(1);
  await page.unrouteAll();
};

// A save the server refuses puts the boxes back as they were stored.
const aRejectedSaveIsUndone = async (page: Page) => {
  let calls = 0;
  await routeServerFunction(page, 'setCourseDirections', async (route) => {
    calls += 1;
    await route.fulfill({ status: 500, body: 'Internal Server Error' });
  });
  // A click and not `uncheck()`: the refused save can put the box back
  // before `uncheck()` looks at it, which it reports as a failure.
  await toNative(page).click();
  await expect(saveStatus(page)).toHaveText(failedSave);
  await expect(toTarget(page)).toBeEnabled();
  await expect(toNative(page)).toBeEnabled();
  await expect(toTarget(page)).toBeChecked();
  await expect(toNative(page)).toBeChecked();
  await expect(toNative(page)).toBeFocused();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  expect(calls).toBe(1);
  await page.unrouteAll();
  await page.reload();
  await expect(toNative(page)).toBeChecked();
};

test('the practice picker remembers its direction and the settings save directions', async ({
  page,
  signUp,
}) => {
  await signUp({
    courses: [
      {
        kind: 'language',
        name: 'Englisch',
        targetLanguage: 'en',
        practisesRelatedWords: true,
        books: [
          {
            name: 'Green Line 3',
            units: [
              {
                name: 'Unit 6 – Travel',
                words: [
                  word('the ticket', 'die Fahrkarte', 'due'),
                  word('the platform', 'der Bahnsteig', 'due'),
                  word('the luggage', 'das Gepäck', 'known'),
                ],
              },
            ],
            words: [],
          },
        ],
      },
    ],
  });
  await openCourse(page, 'Englisch');
  await thePickerRemembersTheDirection(page);
  await directionsAreSaved(page);
  await aPendingSaveBlocksTheNext(page);
  await aRejectedSaveIsUndone(page);
  await expect(failOnPageErrors(page)).resolves.toBeUndefined();
});
