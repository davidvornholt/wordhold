import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { expect } from '@playwright/test';
import { word } from '../src/features/sample-data/content/sample-models';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { test } from './journey';
import { englishCourse, openUnit, unitName } from './new-vocabulary';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const toTargetPattern = /^Deutsch → Englisch/u;
const toNativePattern = /^Englisch → Deutsch/u;
const mixedPattern = /^Gemischt/u;
const cardStartPattern = /Karten? starten/u;
const studyActionPattern = /^Auswahl /u;
const unlearnedPattern =
  /^4 Karten dieser Auswahl hast du noch nicht kennengelernt\. Abgefragt wird nur, was du schon kennengelernt oder übersprungen hast\./u;

// Practice asks only what has been learned or skipped, so a selection offers
// practice for what is learned and learning for what is still open, and
// practice of a partly learned selection says what it leaves out.
test('a unit’s selection is practised where it is learned and learned where it is open', async ({
  page,
  signUp,
}) => {
  await signUp({
    courses: [
      englishCourse({
        [unitName]: [
          word('memory', 'die Erinnerung', 'unmet'),
          word('holiday', 'die Ferien', 'unmet'),
          word('the referee', 'der Schiedsrichter', 'due'),
        ],
      }),
    ],
  });
  await openUnit(page);
  // Some of the unit's words are saved as a selection first, so their actions
  // are buttons. All of them are the unit itself, so those are links.
  const studyAction = (name: string) =>
    page
      .getByRole('button', { exact: true, name })
      .or(page.getByRole('link', { exact: true, name }));
  const learnSelection = studyAction('Auswahl kennenlernen');
  const practiseSelection = studyAction('Auswahl üben');
  const backToUnit = page.getByRole('link', { name: unitName });

  // A learned word alone is practised in a sitting of its own.
  await page.getByLabel('the referee auswählen').check();
  await expect(practiseSelection).toBeVisible();
  await expect(learnSelection).toHaveCount(0);
  await practiseSelection.click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Auswahl · Üben' }),
  ).toBeVisible();
  await expect(page.getByText('dieser Auswahl hast du noch nicht')).toHaveCount(
    0,
  );
  await page.getByRole('radio', { name: toTargetPattern }).check();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await page.getByRole('link', { name: '1 Karte starten' }).click();
  await expect(page.getByLabel('Deine Antwort')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await backToUnit.click();
  await expect(
    page.getByRole('heading', { level: 1, name: unitName }),
  ).toBeVisible();

  // A selection with open words offers both.
  const selectAll = page.getByRole('checkbox', { name: 'Alle auswählen' });
  await page.getByLabel('the referee auswählen').check();
  await page.getByLabel('memory auswählen').check();
  await expect(selectAll).toHaveAttribute('aria-checked', 'mixed');
  await expect
    .poll(() =>
      selectAll.evaluate(
        (control) => (control as HTMLInputElement).indeterminate,
      ),
    )
    .toBe(true);
  await expect(
    page.getByRole('button', { name: studyActionPattern }),
  ).toHaveText(['Kennenlernen', 'Üben']);
  await selectAll.check();
  await expect(page.getByText('3 Vokabeln ausgewählt')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  await practiseSelection.click();
  await expect(page.getByText(unlearnedPattern)).toBeVisible();
  await expect(backToUnit).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  // The learning pass asks for one direction at a time.
  await learnSelection.click();
  const directions = page.getByText('Welche Richtung?');
  await expect(directions).toBeFocused();
  await expect(page.getByRole('radio', { name: mixedPattern })).toHaveCount(0);
  await expect(page.getByRole('link', { name: cardStartPattern })).toHaveCount(
    0,
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  // The choice is remembered in the browser's storage, and the picker still
  // starts the pass when the browser refuses it.
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get: () => {
        throw new DOMException('Storage blocked', 'SecurityError');
      },
    });
  });
  await page.reload();
  await page.getByRole('radio', { name: toNativePattern }).check();
  await page.getByRole('link', { name: '2 Vokabeln kennenlernen' }).click();
  await expect(
    page.getByRole('heading', { level: 2, name: 'memory' }),
  ).toHaveAttribute('lang', 'en');
  await expect(
    page.getByText('Englisch → Deutsch', { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Schreib die Antwort')).toBeFocused();
  await expect(
    page.getByRole('button', { name: 'Richtung ändern' }),
  ).toHaveCount(0);
});
