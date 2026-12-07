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

// How an element is painted: its color and, for a broken stretch, its
// pattern.
const paint = (page: Page, selector: string): Promise<ReadonlyArray<string>> =>
  page.locator(selector).evaluateAll((elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element);
      return `${style.backgroundColor} ${style.backgroundImage}`;
    }),
  );

// The counts of a round are shares of its cards, so the summary also draws
// them: a bar that is solid for the cards that were right at once and
// broken for those that took a second try.
test('the summary draws how the round went as a bar', async ({ page }) => {
  await page.goto('/?state=practice-session&audio=true');
  const answer = page.getByLabel('Deine Antwort');
  const advance = page.getByRole('button', { exact: true, name: 'Weiter' });

  // Two cards right at once, and between them one missed and written out.
  await answer.fill('memory');
  await answer.press('Enter');
  await advance.click();
  await answer.fill('wrong');
  await answer.press('Enter');
  await page.getByLabel('Schreib die Antwort ab').fill('holiday');
  await advance.click();
  await answer.fill('journey');
  await answer.press('Enter');
  await advance.click();
  // The missed card comes once more and is right.
  await expect(page.getByText('Nachrunde', { exact: true })).toBeVisible();
  await answer.fill('holiday');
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
  await expect(count('Auf Anhieb richtig')).toHaveText('2');
  await expect(count('Nach Fehlern richtig')).toHaveText('1');
  expect(await barShares(page)).toEqual({ done: 2, again: 1, open: 0 });
  // The stretches are as wide as their shares.
  const widths = await page
    .locator('[data-stretch]')
    .evaluateAll((stretches) =>
      stretches.map((stretch) => stretch.getBoundingClientRect().width),
    );
  expect(widths[1]).toBeGreaterThan(0);
  expect(widths[0]).toBeCloseTo(2 * (widths[1] ?? 0), 0);
  expect(widths[2]).toBe(0);

  // Each count that the bar draws carries a piece of its stretch before its
  // label, drawn as the stretch is.
  const marks = page.locator('[data-figure-mark]');
  await expect(marks).toHaveCount(2);
  await expect(
    page
      .getByRole('term')
      .filter({ hasText: 'Auf Anhieb richtig' })
      .locator('[data-figure-mark]'),
  ).toBeVisible();
  await expect(
    page
      .getByRole('term')
      .filter({ hasText: 'Nach Fehlern richtig' })
      .locator('[data-figure-mark]'),
  ).toBeVisible();
  const [solid, broken] = await paint(page, '[data-stretch]');
  // The first stretch is filled, the second is a pattern of strokes.
  expect(solid).toContain('none');
  expect(broken).toContain('repeating-linear-gradient');
  expect(await paint(page, '[data-figure-mark]')).toEqual([solid, broken]);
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
