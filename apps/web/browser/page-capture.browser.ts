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
  pagePhoto,
  readEntry,
  readingKey,
} from './page-photos';
import { expectWorkbenchLayouts } from './verification-layout';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const firstPhoto = { width: 601, height: 843 } as const;
const lastPhoto = { width: 603, height: 845 } as const;

type FileData = {
  readonly name: string;
  readonly type: string;
  readonly base64: string;
};

const fileData = (name: string, type: string, bytes: Buffer): FileData => ({
  name,
  type,
  base64: bytes.toString('base64'),
});

// Playwright cannot drag files in from the desktop, so the drag is dispatched
// as the browser would while photos from the file manager cross the screen.
const dragFiles = async (
  page: Page,
  files: ReadonlyArray<FileData>,
  events: ReadonlyArray<'dragenter' | 'dragover' | 'drop'>,
) => {
  const transfer = await page.evaluateHandle((data) => {
    const dropped = new DataTransfer();
    for (const file of data) {
      const bytes = Uint8Array.from(atob(file.base64), (character) =>
        character.charCodeAt(0),
      );
      dropped.items.add(new File([bytes], file.name, { type: file.type }));
    }
    return dropped;
  }, files);
  for (const type of events) {
    // The browser fires drag events one after another.
    await page.dispatchEvent('body', type, { dataTransfer: transfer });
  }
};

// Playwright cannot write the system clipboard in headless Chromium, so the
// paste is dispatched as the browser would after Ctrl+V with files copied.
const pasteFiles = (page: Page, files: ReadonlyArray<FileData>) =>
  page.evaluate((data) => {
    const pasted = new DataTransfer();
    for (const file of data) {
      const bytes = Uint8Array.from(atob(file.base64), (character) =>
        character.charCodeAt(0),
      );
      pasted.items.add(new File([bytes], file.name, { type: file.type }));
    }
    document.dispatchEvent(
      new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: pasted,
      }),
    );
  }, files);

// A dense page of twelve words with a unit heading, one of them hard to read.
const firstReading = {
  unitName: 'Unit 2',
  pageNumber: 46,
  pageNumberConfidence: 0.95,
  entries: [
    readEntry('the lighthouse', 'der Leuchtturm'),
    readEntry('the quay', 'der Kai'),
    readEntry('the tide', 'die Gezeiten'),
    readEntry('the anchor', 'der Anker'),
    readEntry('the sail', 'das Segel'),
    readEntry('the shore', 'das Ufer'),
    readEntry('the wave', 'die Welle'),
    readEntry('the cliff', 'die Klippe'),
    readEntry('the seagull', 'die Möwe'),
    readEntry('the ferry', 'die Fähre'),
    readEntry('the bay', 'die Bucht'),
    readEntry('the buoy', 'die Boje', 0.55),
  ],
  overallConfidence: 0.9,
};

const lastReading = {
  unitName: 'Unit 2',
  pageNumber: 47,
  pageNumberConfidence: 0.95,
  entries: [
    readEntry('the island', 'die Insel'),
    readEntry('the beach', 'der Strand'),
  ],
  overallConfidence: 0.9,
};

// The photos: two pages of vocabulary, a file that claims to be a photo and
// is not, which the server refuses, and a text the learner copied along.
const first = fileData(
  'seite-46.png',
  'image/png',
  pagePhoto(firstPhoto.width, firstPhoto.height),
);
const last = pagePhoto(lastPhoto.width, lastPhoto.height);
const broken = fileData('seite-2.png', 'image/png', Buffer.from('kein Foto'));
const notes = fileData('notizen.txt', 'text/plain', Buffer.from('Vokabeln'));

// Photos arrive dragged in, pasted and picked; a pasted text is ignored, and
// a photo picked twice is said to be in the batch already.
const choosePhotos = async (page: Page) => {
  await dragFiles(page, [first], ['dragenter', 'dragover']);
  await expect(
    page.getByText('Loslassen, um die Fotos hinzuzufügen'),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await dragFiles(page, [first], ['drop']);
  await expect(page.getByText('1 Foto ausgewählt')).toBeVisible();
  await expect(
    page.getByText('Mehrere JPEG-, PNG- oder WebP-Dateien'),
  ).toBeVisible();
  await pasteFiles(page, [notes, broken]);
  await expect(page.getByText('2 Fotos ausgewählt')).toBeVisible();
  await page.getByLabel('Fotos auswählen').setInputFiles([
    { name: 'seite-47.png', mimeType: 'image/png', buffer: last },
    {
      name: first.name,
      mimeType: first.type,
      buffer: Buffer.from(first.base64, 'base64'),
    },
  ]);
  await expect(page.getByText('3 Fotos ausgewählt')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText(
    '1 Foto war schon in der Auswahl.',
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
};

// While the batch is read, it takes no more photos. A page the server
// refused keeps the batch open until it is retried or removed.
const readTheBatch = async (page: Page) => {
  await page.getByRole('button', { name: '3 Seiten auslesen' }).click();
  const progress = page.getByText('2 von 3 Seiten verarbeitet');
  await expect(progress).toBeVisible();
  // Photos not yet in the batch, so only the lock can keep them out.
  const latecomer = fileData('seite-48.png', 'image/png', pagePhoto(605, 849));
  await dragFiles(page, [latecomer], ['dragenter', 'dragover']);
  await expect(
    page.getByText('Loslassen, um die Fotos hinzuzufügen'),
  ).toHaveCount(0);
  await dragFiles(page, [latecomer], ['drop']);
  await pasteFiles(page, [
    fileData('image.png', 'image/png', pagePhoto(607, 853)),
  ]);
  await expect(progress).toBeVisible();
  await expect(page.getByText('von 4 Seiten verarbeitet')).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  await expect(page.getByText('3 von 3 Seiten verarbeitet')).toBeVisible();
  await expect(page.getByText('Hochladen fehlgeschlagen')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Stapel prüfen' })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole('button', { name: 'Erneut versuchen' }),
  ).toBeVisible();
  await expect(page.getByText('Versuche fehlgeschlagene Seiten')).toBeVisible();
  await expect(
    page.getByText(
      'Wiederhole oder entferne fehlgeschlagene Seiten, bevor du den Stapel verlässt.',
    ),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
};

// Removing the refused page lets the last page move up, and the batch is
// checked page by page, in order, with no page left for later.
const checkTheBatch = async (page: Page) => {
  await page.getByRole('button', { name: 'Seite 2 entfernen' }).click();
  await expect(
    page.getByRole('button', { name: 'Seite 3 entfernen' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Seite 2 entfernen' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Erneut versuchen' }),
  ).toHaveCount(0);
  await expect(page.getByText('Der Stapel ist fertig gelesen.')).toBeVisible();
  await expect(page.getByText('fehlgeschlagene Seiten')).toHaveCount(0);
  const review = page.getByRole('link', { name: 'Stapel prüfen' });
  await expect(review).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  await review.click();
  await expect(
    page.getByRole('heading', { name: 'Seite 1 von 2' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Diese Seite später prüfen' }),
  ).toHaveCount(0);
  await expect(page.locator('form li[data-row-id]')).toHaveCount(12);
  await expect(
    page.getByText('Unsicher gelesen.', { exact: true }),
  ).toHaveCount(1);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await expectWorkbenchLayouts(page, '12 Einträge importieren und weiter');

  // Leaving a page returns to its stack, which leads back into the review.
  await page.getByRole('link', { name: 'Seitenstapel' }).click();
  await expect(
    page.getByRole('heading', { name: 'Seiten im Stapel' }),
  ).toBeVisible();
  await expect(page.getByText('Buchseite 46')).toBeVisible();
  await expect(page.getByText('Buchseite 47')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.getByRole('link', { name: 'Prüfung beginnen' }).click();

  await page
    .getByRole('button', { name: '12 Einträge importieren und weiter' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Seite 2 von 2' }),
  ).toBeVisible();
  await expect(page.locator('form li[data-row-id]')).toHaveCount(2);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await page.getByRole('button', { name: '2 Einträge importieren' }).click();
  await expect(page).toHaveURL('/');
  await expect(
    page.getByRole('heading', { name: 'Offene Importe' }),
  ).toHaveCount(0);
};

test('photographed pages are read as one stack and checked page by page', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({
    courses: [
      englishCourse([
        { name: 'Unit 1', words: [word('the harbour', 'der Hafen', 'due')] },
        { name: 'Unit 2', words: [word('the coast', 'die Küste', 'met')] },
      ]),
    ],
  });
  const courseId = await database(courseIdOf(member.userId, 'English A2'));
  await modelAnswers(
    readingKey(firstPhoto.width, firstPhoto.height),
    firstReading,
  );
  // The last page is read slowly, so the batch is seen while it is read.
  await modelAnswers(
    readingKey(lastPhoto.width, lastPhoto.height),
    lastReading,
    { delayMs: 3000 },
  );
  await page.goto(`/courses/${courseId}/import`);
  await expect(page.locator('form')).toHaveAttribute('aria-busy', 'false');
  await expect(page.getByLabel('Fotos auswählen')).toBeAttached();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  await choosePhotos(page);
  await readTheBatch(page);
  await checkTheBatch(page);
});
