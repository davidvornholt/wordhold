import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { word } from '../src/features/sample-data/content/sample-models';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { modelAnswers } from './fake-providers/script';
import { test } from './journey';
import {
  courseIdOf,
  englishCourse,
  readEntry,
  readingKey,
  vocabularyReading,
  writeImportSession,
} from './page-photos';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const unreadPhoto = { width: 607, height: 851 } as const;
const firstStack = 'English A2, 3 Seiten, 24.8.2026';
const laterStack = 'English A2, 2 Seiten, 25.8.2026';

// Resuming the later batch opens its unread page, which is read again.
const readTheUnreadPage = async (page: Page) => {
  await page
    .getByRole('link', { name: `Stapel fortsetzen: ${laterStack}` })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Seite 1 von 2' }),
  ).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'Fotografierte Vokabelseite' }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Die Seite wurde noch nicht ausgelesen oder das Auslesen ist fehlgeschlagen.',
    ),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await modelAnswers(readingKey(unreadPhoto.width, unreadPhoto.height), {
    entries: [
      readEntry('the quay', 'der Kai'),
      readEntry('the tide', 'die Gezeiten'),
    ],
    overallConfidence: 0.9,
  });
  await page.getByRole('button', { name: 'Erneut auslesen' }).click();
  await expect(page.locator('form li[data-row-id]')).toHaveCount(2);
  await expect(
    page.getByRole('button', { name: '2 Einträge importieren und weiter' }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await page.getByRole('link', { name: 'Seitenstapel' }).click();
  await page.getByRole('link', { name: 'Übersicht' }).click();

  await expect(
    page.getByTestId('open-imports').getByRole('listitem'),
  ).toHaveCount(2);
};

// A batch is discarded only once that is confirmed; keeping it returns
// focus to the key that asked.
const discardBothBatches = async (page: Page) => {
  const discardFirst = page.getByRole('button', {
    name: `Stapel löschen: ${firstStack}`,
  });
  await discardFirst.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByText('3 Seiten und die Fotos werden endgültig gelöscht.'),
  ).toBeVisible();
  const confirm = page.getByRole('button', { name: 'Endgültig löschen' });
  await expect(confirm).toBeFocused();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(discardFirst).toBeFocused();
  await page.keyboard.press('Enter');
  await confirm.press('Enter');

  // With another batch left, focus goes to the list's heading.
  await expect(discardFirst).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Offene Importe' }),
  ).toBeFocused();
  const discardLater = page.getByRole('button', {
    name: `Stapel löschen: ${laterStack}`,
  });
  await expect(discardLater).toBeVisible();

  // The last batch takes the list with it, so focus goes to the page title.
  await discardLater.press('Enter');
  await confirm.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Offene Importe' }),
  ).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await page.reload();
  await expect(page.getByText('Angemeldet als Lena')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Offene Importe' }),
  ).toHaveCount(0);
};

test('open imports on the overview are resumed, read again and discarded', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({
    courses: [
      englishCourse([
        { name: 'Unit 1', words: [word('the harbour', 'der Hafen', 'due')] },
      ]),
    ],
  });
  // Two batches photographed on two days and left unchecked. The later
  // one's first page could not be read.
  const courseId = await database(courseIdOf(member.userId, 'English A2'));
  const read = vocabularyReading([
    readEntry('the lighthouse', 'der Leuchtturm'),
  ]);
  await database(
    writeImportSession({
      courseId,
      capturedAt: new Date('2026-08-24T08:00:00Z'),
      pages: [{ reading: read }, { reading: read }, { reading: read }],
    }),
  );
  await database(
    writeImportSession({
      courseId,
      capturedAt: new Date('2026-08-25T08:00:00Z'),
      pages: [{ reading: null, photo: unreadPhoto }, { reading: read }],
    }),
  );
  await page.reload();

  // Each batch is one stack, however many pages it holds.
  const openImports = page.getByTestId('open-imports');
  await expect(openImports.getByRole('listitem')).toHaveCount(2);
  await expect(openImports.getByText('3 Seiten · 24.8.2026')).toBeVisible();
  await expect(openImports.getByText('2 Seiten · 25.8.2026')).toBeVisible();
  await expect(
    page.getByRole('link', { name: `Stapel fortsetzen: ${firstStack}` }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  await readTheUnreadPage(page);
  await discardBothBatches(page);
});
