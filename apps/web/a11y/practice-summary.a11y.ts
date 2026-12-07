import { scanWcag22AaViolations } from '@davidvornholt/a11y-testing/axe';
import { expect, test } from '@playwright/test';
import { assertNoAccessibilityViolations } from './a11y-assertions';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// Playwright's Page type reaches this file only through the test fixtures.
type Page = Parameters<Parameters<typeof test>[2]>[0]['page'];

// How much of the summary's bar each of its stretches takes, in cards.
const barShares = (page: Page) =>
  page
    .locator('[data-stretch]')
    .evaluateAll((stretches) =>
      Object.fromEntries(
        stretches.map((stretch) => [
          stretch.getAttribute('data-stretch'),
          Number(getComputedStyle(stretch).flexGrow),
        ]),
      ),
    );

test('a one-card session uses the singular progress label', async ({
  page,
}) => {
  await page.goto('/?state=practice');
  await expect(page.getByText('0 von 1 Karte bearbeitet')).toBeVisible();
  await expect(page.getByText('0 von 1 Karten bearbeitet')).toHaveCount(0);
});

test('a completed one-card session uses the singular summary label', async ({
  page,
}) => {
  await page.goto('/?state=practice-complete-one-card');
  const heading = page.getByRole('heading', {
    level: 2,
    name: 'Für jetzt geschafft',
  });
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(
    page.getByText('Erster Durchgang: 1 von 1 Karte', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Erster Durchgang: 1 von 1 Karten', { exact: true }),
  ).toHaveCount(0);
});

test('an ungraded one-card session uses the singular summary label', async ({
  page,
}) => {
  await page.goto('/?state=practice-ungraded-one-card');
  const heading = page.getByRole('heading', {
    level: 2,
    name: 'Für jetzt geschafft',
  });
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(
    page.getByText('Erster Durchgang: 1 von 1 Karte', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Erster Durchgang: 1 von 1 Karten', { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText(
      '1 Karte konnte nicht bewertet werden. Lernstand und Termin blieben unverändert.',
    ),
  ).toBeVisible();
});

// The counts of a round are shares of its cards, so the summary also draws
// them: the round's bar as it ended, solid for the cards that were right at
// once and broken for those that took a second try.
test('the summary draws how the round went as a bar', async ({ page }) => {
  await page.goto('/?state=practice-session');
  const answer = page.getByLabel('Deine Antwort');
  const advance = page.getByRole('button', { exact: true, name: 'Weiter' });

  // One card missed and written out, one right at once.
  await answer.fill('wrong');
  await answer.press('Enter');
  await page.getByLabel('Schreib die Antwort ab').fill('memory');
  await advance.click();
  await answer.fill('holiday');
  await answer.press('Enter');
  await advance.click();
  // The missed card comes once more and is right.
  await expect(page.getByText('Nachrunde', { exact: true })).toBeVisible();
  await answer.fill('memory');
  await answer.press('Enter');
  await advance.click();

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
  expect(await barShares(page)).toEqual({ done: 1, again: 1, open: 0 });
  // The stretches are as wide as their shares.
  const widths = await page
    .locator('[data-stretch]')
    .evaluateAll((stretches) =>
      stretches.map((stretch) => stretch.getBoundingClientRect().width),
    );
  expect(widths[0]).toBeGreaterThan(0);
  expect(widths[0]).toBeCloseTo(widths[1] ?? 0, 0);
  expect(widths[2]).toBe(0);
  assertNoAccessibilityViolations(await scanWcag22AaViolations(page));
});

test('a card that could not be judged stays faint in the summary bar', async ({
  page,
}) => {
  await page.goto('/?state=practice-ungraded-one-card');
  await expect(
    page.getByRole('heading', { level: 2, name: 'Für jetzt geschafft' }),
  ).toBeVisible();
  expect(await barShares(page)).toEqual({ done: 0, again: 0, open: 1 });
});
