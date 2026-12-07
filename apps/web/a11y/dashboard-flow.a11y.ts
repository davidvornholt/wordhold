import { scanWcag22AaViolations } from '@davidvornholt/a11y-testing/axe';
import { expect, test } from '@playwright/test';
import { assertNoAccessibilityViolations } from './a11y-assertions';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const daysInWeek = 7;
const HALF = 0.5;
const firstReviewPattern = /erste Abfrage/u;
const backlogPattern = /6 noch kennenlernen/u;

test('the overview opens with today, one primary action and the week', async ({
  page,
}) => {
  await page.goto('/?state=dashboard');

  await expect(
    page.getByRole('heading', { level: 1, name: '6 Karten bereit' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Jetzt üben' })).toBeVisible();
  const week = page.getByRole('list', { name: 'Die letzten sieben Tage' });
  await expect(week.getByRole('listitem')).toHaveCount(daysInWeek);
  await expect(week.getByText('Do: nicht geübt')).toBeAttached();
  await expect(week.getByText('Heute: geübt')).toBeAttached();
  await expect(page.getByText('4 Tage in Folge')).toBeVisible();
  await expect(page.getByText('9 von 18 sicher')).toBeVisible();
  // The same as a bar: solid for the half of the course that is known.
  const bar = page.locator('[data-known-bar]').first();
  const [whole, solid] = await Promise.all([
    bar.boundingBox(),
    bar.locator('span').first().boundingBox(),
  ]);
  expect((solid?.width ?? 0) / (whole?.width ?? 1)).toBeCloseTo(HALF, 2);
  // The wordmark is read once, though its letters stand over its text.
  await expect(
    page.getByRole('link', { name: 'Wordhold', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Angemeldet als David')).toBeVisible();
  assertNoAccessibilityViolations(await scanWcag22AaViolations(page));
});

test('a resting course leads with new vocabulary without exposing the backlog', async ({
  page,
}) => {
  await page.goto('/?state=dashboard-learning');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Alles für heute wiederholt' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Jetzt üben' })).toHaveCount(0);
  await expect(page.getByText('Neue Vokabeln verfügbar')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Neue Vokabeln kennenlernen' }),
  ).toBeVisible();
  await expect(page.getByText(firstReviewPattern)).toHaveCount(0);
  await expect(page.getByText(backlogPattern)).toHaveCount(0);
});

test('an empty account shows an open week and no streak', async ({ page }) => {
  await page.goto('/?state=dashboard-empty');

  await expect(page.getByText('Noch keine Serie')).toBeVisible();
  await expect(page.getByText('Noch keine Vokabeln.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Jetzt üben' })).toHaveCount(0);
});

test('with several courses the Heute action names the course it opens', async ({
  page,
}) => {
  await page.goto('/?state=dashboard-two-courses');

  await expect(
    page.getByRole('heading', { level: 1, name: '26 Karten bereit' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Jetzt üben' })).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Französisch üben · 20 Karten' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: '6 Karten üben' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: '20 Karten üben' }),
  ).toBeVisible();
  assertNoAccessibilityViolations(await scanWcag22AaViolations(page));
});

test('the courses stand above the Wackelkandidaten, and a name opens its course', async ({
  page,
}) => {
  await page.goto('/?state=dashboard');

  const sections = await page
    .getByRole('heading', { level: 2 })
    .allTextContents();
  expect(sections).toContain('Sprachen');
  expect(sections.indexOf('Sprachen')).toBeLessThan(
    sections.indexOf('Wackelkandidaten'),
  );
  // The name is read once, though its letters stand over its text.
  const name = page.getByRole('heading', { level: 3, name: 'English A2' });
  await expect(name.locator('.word')).toHaveCount(1);
  await name.getByRole('button', { name: 'English A2', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-fixture', 'course');
});

test('a course name too long to stand in letters is set as text', async ({
  page,
}) => {
  await page.goto('/?state=dashboard&name=long');

  const name = page.getByRole('heading', {
    level: 3,
    name: 'Englisch für Fortgeschrittene',
  });
  await expect(name).toBeVisible();
  await expect(name.locator('.word')).toHaveCount(0);
  assertNoAccessibilityViolations(await scanWcag22AaViolations(page));
  await name.getByRole('button').click();
  await expect(page.locator('body')).toHaveAttribute('data-fixture', 'course');
});

test('the Wackelkandidaten start a sitting of exactly those words', async ({
  page,
}) => {
  await page.goto('/?state=dashboard');

  // The word may be due today, so only its question side stands there.
  const fragile = page.getByRole('listitem').filter({ hasText: 'Erinnerung' });
  await expect(fragile).toContainText('2× daneben · English A2');
  await expect(fragile).not.toContainText('memory');
  await expect(fragile.getByRole('link')).toHaveCount(0);
  await expect(fragile.getByRole('button')).toHaveCount(0);
  await page.getByRole('button', { name: 'Wackelkandidaten üben' }).click();
  await expect(page.locator('body')).toHaveAttribute(
    'data-fixture',
    'study-start',
  );
});

test('Enter presses the key of the overview', async ({ page }) => {
  await page.goto('/?state=dashboard');

  await expect(page.getByRole('button', { name: 'Jetzt üben' })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('body')).toHaveAttribute(
    'data-fixture',
    'practice',
  );
});
