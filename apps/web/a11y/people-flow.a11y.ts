import { scanWcag22AaViolations } from '@davidvornholt/a11y-testing/axe';
import { expect, test } from '@playwright/test';
import { assertNoAccessibilityViolations } from './a11y-assertions';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const recoveryNotePattern = /Der neue Passkey ersetzt alle bisherigen/u;
// A cost with more than two places after the comma.
const fractionsOfACent = /,\d{3,}\s\$/u;

test('an invitation shows its link once and lists the person as pending', async ({
  page,
}) => {
  await page.goto('/?state=people');

  await page.getByRole('textbox', { name: 'Name' }).fill('Emil');
  await page
    .getByRole('button', { name: 'Einladung erstellen', exact: true })
    .click();

  const heading = page.getByRole('heading', { name: 'Einladung für Emil' });
  await expect(heading).toBeFocused();
  await expect(
    page.getByRole('textbox', { name: 'Link zum Einrichten' }),
  ).toHaveValue(
    'https://wordhold.example/join#pX8f2LqZr4Tn7VbW1cYk9HsD3mJa6UeG0oRiQyNt5Ew',
  );
  const emil = page.getByRole('listitem').filter({
    has: page.getByRole('heading', { name: 'Emil', exact: true }),
  });
  await expect(emil.getByText('Wartet auf die Einrichtung')).toBeVisible();
  assertNoAccessibilityViolations(await scanWcag22AaViolations(page));

  await page.getByRole('button', { name: 'Ausblenden' }).click();
  await expect(heading).toHaveCount(0);
});

test('the administrator recovers, suspends and deletes accounts', async ({
  page,
}) => {
  await page.goto('/?state=people');
  const row = (name: string) =>
    page.getByRole('listitem').filter({
      has: page.getByRole('heading', { level: 3, name, exact: true }),
    });

  // What is done to an account now and then is folded away under "Verwalten".
  await expect(
    row('Anna').getByRole('button', {
      name: 'Wiederherstellungscode erstellen',
    }),
  ).toHaveCount(0);
  await row('Anna').getByRole('button', { name: 'Verwalten' }).click();
  await row('Anna')
    .getByRole('button', { name: 'Wiederherstellungscode erstellen' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Wiederherstellungscode für Anna' }),
  ).toBeFocused();
  await expect(page.getByText(recoveryNotePattern)).toBeVisible();

  // A suspension withdraws the code, so its link disappears with it.
  await row('Anna').getByRole('button', { name: 'Zugang sperren' }).click();
  await expect(row('Anna').getByText('Gesperrt')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Wiederherstellungscode für Anna' }),
  ).toHaveCount(0);
  await expect(
    row('Anna').getByRole('button', { name: 'Zugang freigeben' }),
  ).toBeVisible();

  await row('Clara').getByRole('button', { name: 'Verwalten' }).click();
  await row('Clara').getByRole('button', { name: 'Löschen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Clara löschen?' });
  await expect(
    dialog.getByRole('button', { name: 'Endgültig löschen' }),
  ).toBeFocused();
  assertNoAccessibilityViolations(await scanWcag22AaViolations(page));
  await dialog.getByRole('button', { name: 'Endgültig löschen' }).click();
  await expect(row('Clara')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { level: 2, name: 'Konten' }),
  ).toBeFocused();

  // The administrator's own account is managed through GitHub.
  await expect(row('David').getByRole('button')).toHaveCount(0);
});

test('the administrator opens a person’s progress without practice actions', async ({
  page,
}) => {
  await page.goto('/?state=people');
  await page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: 'Anna', exact: true }) })
    .getByRole('button', { name: 'Lernstand ansehen' })
    .click();

  await expect(page.locator('body')).toHaveAttribute(
    'data-fixture',
    'people-progress',
  );
  await expect(
    page.getByRole('heading', { level: 1, name: 'Lernstand von Anna' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Englisch' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Biologie' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Jetzt üben' })).toHaveCount(0);
});

test('the costs are given to the cent', async ({ page }) => {
  await page.goto('/?state=people');
  const costs = page.getByRole('region', { name: 'KI-Kosten' });
  // No-break spaces stand before the sign and after "<".
  await expect(costs.getByText('0,43\u00a0$', { exact: true })).toBeVisible();
  await expect(costs.getByText('1,08\u00a0$').first()).toBeVisible();
  // What cost less than a cent is not shown as free.
  await expect(
    costs.getByText('<\u00a00,01\u00a0$', { exact: true }).first(),
  ).toBeVisible();
  await expect(costs.getByText(fractionsOfACent)).toHaveCount(0);
});

// Where the browser lets a page draw the list of a choice, as the browser
// of these tests does, the list is drawn in the page's colors and letters.
test('the list of periods is part of the page', async ({ page }) => {
  await page.goto('/?state=people');
  const period = page.getByLabel('Zeitraum');
  await period.click();
  const chosen = page.getByRole('option', { name: 'Letzte 30 Tage' });
  await expect(chosen).toBeVisible();
  const look = await period.evaluate((select) => {
    const list = getComputedStyle(select, '::picker(select)');
    const body = getComputedStyle(document.body);
    return {
      list: [list.backgroundColor, list.color, list.fontFamily],
      page: [
        getComputedStyle(document.documentElement).backgroundColor,
        body.color,
        body.fontFamily,
      ],
    };
  });
  expect(look.list).toEqual(look.page);
  // The list is as wide as the field it hangs from.
  const [field, entry] = await Promise.all([
    period.boundingBox(),
    chosen.boundingBox(),
  ]);
  expect(entry?.x).toBeGreaterThanOrEqual(field?.x ?? 0);
  expect((entry?.x ?? 0) + (entry?.width ?? 0)).toBeLessThanOrEqual(
    (field?.x ?? 0) + (field?.width ?? 0),
  );

  // The open list is read as well as the page behind it.
  assertNoAccessibilityViolations(await scanWcag22AaViolations(page));
  if (await chosen.isHidden()) {
    await period.click();
  }

  await page.getByRole('option', { name: 'Letzte 7 Tage' }).click();
  await expect(period).toHaveValue('7');
  await expect(period).toBeFocused();
});

// Forced colors take away the ground the field's arrow is drawn as, and
// the page's mark for the entry the keyboard is on.
test('where colors are forced the browser draws the list of periods', async ({
  page,
}) => {
  await page.goto('/?state=people');
  const period = page.getByLabel('Zeitraum');
  await expect(period).toHaveCSS('appearance', 'base-select');
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(period).toHaveCSS('appearance', 'auto');
});
