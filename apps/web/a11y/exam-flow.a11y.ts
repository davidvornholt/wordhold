import { scanWcag22AaViolations } from '@davidvornholt/a11y-testing/axe';
import { expect, test } from '@playwright/test';
import { assertNoAccessibilityViolations } from './a11y-assertions';

const holidaysPattern = /Unit 3 – Holidays/u;
const openHolidaysPattern = /^Einzeln wählen \(.*Unit 3 – Holidays\)$/u;
const beachPattern = /^beach/u;
const switchedOffPattern = /In den Einstellungen ausgeschaltet/u;
const givenUpPattern = /^abgebrochen/u;
const underwayPattern = /^läuft/u;

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// Playwright's Page type reaches this file only through the test fixtures.
type Page = Parameters<Parameters<typeof test>[2]>[0]['page'];

// A figure or a standing word as it is read out. Its letters are drawn
// beside that text, hidden from assistive technology.
const figures = (page: Page) =>
  page.getByRole('definition').locator('span.sr-only');
const missedPrompts = (page: Page) =>
  page
    .getByRole('list', { name: 'In der letzten Runde falsch' })
    .getByRole('listitem')
    .locator('span.sr-only');

// A test covers whole units, with single words left out after opening one.
test('a test is put together from a unit without one of its words', async ({
  page,
}) => {
  await page.goto('/?state=course');
  await page.getByRole('button', { name: 'Neuer Test' }).click();
  await expect(page.locator('body')).toHaveAttribute(
    'data-fixture',
    'exam-new',
  );
  // The course learns only one way round, but the test asks both.
  await expect(page.getByText(switchedOffPattern)).toBeVisible();

  const holidays = page.getByRole('checkbox', { name: holidaysPattern });
  await holidays.check();
  await expect(page.getByText('4 ausgewählt', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: openHolidaysPattern }).click();
  await page.getByRole('checkbox', { name: beachPattern }).uncheck();
  await expect(holidays).toHaveAttribute('aria-checked', 'mixed');
  await expect(page.getByText('3 ausgewählt', { exact: true })).toBeVisible();
  assertNoAccessibilityViolations(await scanWcag22AaViolations(page));

  const save = page.getByRole('button', { name: 'Test anlegen' });
  await save.click();
  await expect(page.getByText('Gib dem Test einen Namen.')).toBeVisible();
  await page.getByLabel('Name').fill('Vokabeltest Unit 3');
  await save.click();
  await expect(page.locator('body')).toHaveAttribute(
    'data-fixture',
    'exam-fresh',
  );
});

// The standing is numbers only: the last round and how its cards went as
// figures, the change, and each round's share right. The missed cards show
// only what they ask, and a given-up round stays in the history.
test('a test shows its standing and its rounds', async ({ page }) => {
  await page.goto('/?state=exam');
  await expect(
    page.getByText('10 von 12 richtig · 25 Prozentpunkte besser als davor', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('img', {
      name: 'Richtig je Runde: 4.11. 42 %, 6.11. 58 %, 9.11. 83 %',
    }),
  ).toBeVisible();
  await expect(page.getByRole('term')).toHaveText([
    'Letzte Runde, 9.11.2026',
    'zweimal richtig',
    'nur zuletzt richtig',
    'falsch',
  ]);
  await expect(figures(page)).toHaveText(['83 %', '6', '4', '2']);
  await expect(missedPrompts(page)).toHaveText(['der Strand', 'to win']);
  await expect(page.getByText('beach')).toHaveCount(0);
  await expect(page.getByText('gewinnen')).toHaveCount(0);
  await expect(page.getByText(givenUpPattern)).toBeVisible();
  await expect(page.getByText(underwayPattern)).toBeVisible();
  assertNoAccessibilityViolations(await scanWcag22AaViolations(page));
  await page.getByRole('button', { name: 'Diese Fehler üben' }).click();
  await expect(page.locator('body')).toHaveAttribute(
    'data-fixture',
    'study-session',
  );
});

// The course page shows its first three tests and folds the older ones away,
// one click from opening.
test('older tests fold away on the course page', async ({ page }) => {
  await page.goto('/?state=course');
  const tests = page.getByRole('region', { name: 'Tests' });
  for (const name of [
    'Vokabeltest Unit 3 und 4',
    'Wortschatz Holidays',
    'Vokabeltest Unit 2',
  ]) {
    await expect(tests.getByRole('button', { name })).toBeVisible();
  }
  const older = tests.getByRole('button', { name: 'Vokabeltest Unit 1' });
  await expect(older).toBeHidden();
  await tests.getByText('2 weitere Tests', { exact: true }).click();
  await expect(older).toBeVisible();
  await expect(
    tests.getByRole('button', { name: 'Unregelmäßige Verben' }),
  ).toBeVisible();
  assertNoAccessibilityViolations(await scanWcag22AaViolations(page));
  await older.click();
  await expect(page.locator('body')).toHaveAttribute('data-fixture', 'exam');
});
