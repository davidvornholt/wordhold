import { scanWcag22AaViolations } from '@davidvornholt/a11y-testing/axe';
import { expect, test } from '@playwright/test';
import {
  assertNoAccessibilityViolations,
  placeholderContrast,
} from './a11y-assertions';

type Page = Parameters<Parameters<typeof test>[2]>[0]['page'];

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const figures = (page: Page) => page.getByRole('definition');

// How much of the summary's bar each of its stretches takes, in sentences.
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

test('a round of sentences is translated, corrected and summed up', async ({
  page,
}) => {
  await page.goto('/?state=sentence-practice');
  await expect(page.getByText('Übersetze auf Englisch')).toBeVisible();
  await expect(
    page.getByRole('heading', {
      level: 2,
      name: 'Meine Schwester arbeitet in einem Krankenhaus.',
    }),
  ).toBeVisible();
  // The sentence without a German side has left the round.
  await expect(page.getByText('0 von 2 Sätzen bearbeitet')).toBeVisible();
  const field = page.getByLabel('Deine Übersetzung');
  await expect(field).toBeFocused();
  await expect(field).toHaveAccessibleDescription(
    'Meine Schwester arbeitet in einem Krankenhaus. Verwende das Wort für „Schwester“.',
  );
  await expect(field).toHaveAttribute('lang', 'en');
  // The hint in an empty field is read like body text, in either theme.
  expect(await placeholderContrast(field)).toBeGreaterThanOrEqual(4.5);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await placeholderContrast(field)).toBeGreaterThanOrEqual(4.5);
  await page.emulateMedia({ colorScheme: 'light' });

  await field.fill('My sister is working at a hospitel.');
  await field.press('Enter');
  const feedback = page.getByRole('status');
  await expect(feedback).toContainText('Noch nicht richtig');
  await expect(feedback.getByText('Korrigiert', { exact: true })).toBeVisible();
  await expect(
    feedback.getByText('My sister is working at a hospital.', { exact: true }),
  ).toBeVisible();
  await expect(
    feedback.getByText('Musterlösung', { exact: true }),
  ).toBeVisible();
  await expect(
    feedback.getByText('My sister works in a hospital.', { exact: true }),
  ).toBeVisible();
  const next = page.getByRole('button', { name: 'Weiter' });
  await expect(next).toBeFocused();
  assertNoAccessibilityViolations(await scanWcag22AaViolations(page));

  await next.press('Enter');
  await expect(
    page.getByRole('heading', {
      level: 2,
      name: 'Ich lese gerade ein spannendes Buch.',
    }),
  ).toBeVisible();
  await expect(page.getByText('1 von 2 Sätzen bearbeitet')).toBeVisible();
  await expect(field).toBeFocused();
  await field.fill("I'm reading an exciting book.");
  await page.getByRole('button', { name: 'Prüfen' }).click();
  await expect(page.getByRole('status')).toContainText('Richtig');
  await expect(
    page.getByRole('status').getByText('Auch möglich', { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('status')
      .getByText('I am reading an exciting book.', { exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Weiter' }).click();
  // The missed sentence comes back until it is translated correctly.
  await expect(page.getByText('Nachrunde', { exact: true })).toBeVisible();
  await expect(page.getByText('1 Satz noch einmal')).toBeVisible();
  await expect(
    page.getByText('Übersetze auf Englisch · Noch einmal'),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', {
      level: 2,
      name: 'Meine Schwester arbeitet in einem Krankenhaus.',
    }),
  ).toBeVisible();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('');
  await field.fill('My sister works in a hospital.');
  await field.press('Enter');
  await expect(page.getByRole('status')).toContainText('Diesmal richtig');
  assertNoAccessibilityViolations(await scanWcag22AaViolations(page));

  await page.getByRole('button', { name: 'Weiter' }).click();
  const heading = page.getByRole('heading', {
    level: 2,
    name: 'Runde beendet',
  });
  await expect(heading).toBeFocused();
  await expect(page.getByText('2 Sätze', { exact: true })).toBeVisible();
  // "Auf Anhieb richtig" and "Nach Fehlern richtig", in that order.
  await expect(figures(page)).toHaveText(['1', '1']);
  // The same as a bar: half solid, half broken.
  expect(await barShares(page)).toEqual({ done: 1, again: 1, open: 0 });
  assertNoAccessibilityViolations(await scanWcag22AaViolations(page));
});

test('a sentence given up on shows the stored translation', async ({
  page,
}) => {
  await page.goto('/?state=sentence-practice');
  await page.getByRole('button', { name: 'Weiß ich nicht' }).click();
  await expect(page.getByRole('status')).toContainText('Nicht gewusst');
  await expect(
    page.getByRole('status').getByText('Musterlösung', { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('status')
      .getByText('My sister works in a hospital.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Weiter' })).toBeFocused();
  // Giving up is the learner's own verdict; there is nothing to overrule.
  await expect(
    page.getByRole('button', { name: 'Als richtig werten' }),
  ).toHaveCount(0);
});

test('a verdict the learner disagrees with counts as correct when overruled', async ({
  page,
}) => {
  await page.goto('/?state=sentence-practice');
  const field = page.getByLabel('Deine Übersetzung');
  await field.fill('My sister is working at a hospitel.');
  await field.press('Enter');
  await expect(page.getByRole('status')).toContainText('Noch nicht richtig');
  await page.getByRole('button', { name: 'Als richtig werten' }).click();

  await expect(
    page.getByRole('heading', {
      level: 2,
      name: 'Ich lese gerade ein spannendes Buch.',
    }),
  ).toBeVisible();
  await expect(page.getByText('1 von 2 Sätzen bearbeitet')).toBeVisible();
  await expect(field).toBeFocused();
  await field.fill("I'm reading an exciting book.");
  await field.press('Enter');
  await expect(page.getByRole('status')).toContainText('Richtig');
  await expect(
    page.getByRole('button', { name: 'Als richtig werten' }),
  ).toHaveCount(0);

  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Runde beendet' }),
  ).toBeFocused();
  // "Auf Anhieb richtig" and "Nach Fehlern richtig", in that order.
  await expect(figures(page)).toHaveText(['2', '0']);
});
