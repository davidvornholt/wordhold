import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { modelAnswers } from './fake-providers/script';
import { test } from './journey';
import { courseIdOf, pagePhoto, readingKey } from './page-photos';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const alreadyInSubject = /Schon im Fach\./u;
const readUncertainly = /Unsicher gelesen\./u;
const pageIdInUrl = /\/pages\/(?<pageId>[^/]+)\/verify/u;

const notesPhoto = { width: 611, height: 857 } as const;

const alkanes = [
  ['Methan', 'CH₄'],
  ['Ethan', 'C₂H₆'],
  ['Propan', 'C₃H₈'],
  ['Butan', 'C₄H₁₀'],
  ['Pentan', 'C₅H₁₂'],
  ['Hexan', 'C₆H₁₄'],
  ['Heptan', 'C₇H₁₆'],
  ['Octan', 'C₈H₁₈'],
] as const;

// What the model reads from the notes: two defined terms, a table of
// alkanes, and one name it is unsure of. The subject already has Methan.
const notesReading = {
  textTop: 'up',
  terms: [
    {
      term: 'Alkan',
      definition:
        'Organische Verbindung mit der Summenformel CₙH₂ₙ₊₂; n = 1, 2, 3, …',
      confidence: 0.95,
    },
    {
      term: 'Homologe Reihe',
      definition:
        'Reihe von organischen Molekülen, deren aufeinanderfolgende Glieder sich um CH₂ unterscheiden',
      confidence: 0.9,
    },
    ...alkanes.map(([term, definition]) => ({
      term,
      definition,
      confidence: 0.95,
    })),
    { term: 'Trindecan', definition: 'C₁₃H₂₈', confidence: 0.55 },
  ],
};

const termFields = (page: Page) =>
  page.getByRole('textbox', { exact: true, name: 'Begriff' });
const definitionFields = (page: Page) =>
  page.getByRole('textbox', { exact: true, name: 'Erklärung' });
const submitButton = (page: Page, label: string) =>
  page.getByRole('button', { exact: true, name: label });

const savedTerms = (pageId: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    return yield* sql<{ readonly term: string; readonly definition: string }>`
      select target_text as term, native_text as definition from entries
      where page_id = ${pageId} order by target_text`;
  });

// The first reading of a blurred photo finds nothing; read again, the notes
// give eleven terms, one of them already in the subject and one read
// uncertainly. Returns the page's id.
const readTheNotes = async (page: Page, courseId: string) => {
  const key = readingKey(notesPhoto.width, notesPhoto.height);
  await modelAnswers(key, { textTop: 'up', terms: [] });
  await page.goto(`/courses/${courseId}`);
  await page.getByRole('link', { name: 'Notizen fotografieren' }).click();
  await expect(
    page.getByRole('heading', { name: 'Chemie: Notizen fotografieren' }),
  ).toBeVisible();
  await expect(page.locator('form')).toHaveAttribute('aria-busy', 'false');
  await page.getByLabel('Fotos auswählen').setInputFiles({
    name: 'alkane.png',
    mimeType: 'image/png',
    buffer: pagePhoto(notesPhoto.width, notesPhoto.height),
  });
  await page.getByRole('button', { name: '1 Seite auslesen' }).click();
  await page.getByRole('link', { name: 'Stapel prüfen' }).click();

  await expect(
    page.getByText(
      'Auf dem Foto wurden keine Begriffe erkannt. Lies es noch einmal aus oder trage die Begriffe selbst ein.',
    ),
  ).toBeVisible();
  await expect(submitButton(page, 'Erneut auslesen')).toBeEnabled();
  await expect(submitButton(page, 'Seite abschließen')).toBeEnabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  const pageId = pageIdInUrl.exec(page.url())?.groups?.pageId ?? '';

  await modelAnswers(key, notesReading);
  await submitButton(page, 'Erneut auslesen').click();
  await expect(
    page.getByRole('img', { name: 'Fotografierte Notizen' }),
  ).toBeVisible();
  await expect(termFields(page)).toHaveCount(11);
  await expect(page.getByText('Schon im Fach.')).toBeVisible();
  await expect(
    page.getByText('1 Begriff ist schon eingetragen und wird übersprungen.'),
  ).toBeVisible();
  await expect(submitButton(page, '10 Begriffe eintragen')).toBeEnabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  return pageId;
};

// The checklist leads from flag to flag, and a removed term comes back on
// undo.
const followTheFlags = async (page: Page) => {
  await page
    .getByRole('button', { name: '1 unsicher gelesen – zum nächsten springen' })
    .click();
  const misread = termFields(page).last();
  await expect(misread).toBeFocused();
  await expect(misread).toHaveValue('Trindecan');
  await misread.fill('Tridecan');
  await page
    .getByRole('button', { name: '1 schon vorhanden – zum nächsten springen' })
    .click();
  await expect(termFields(page).nth(2)).toBeFocused();
  await expect(termFields(page).nth(2)).toHaveValue('Methan');
  await expect(termFields(page).nth(2)).toHaveAccessibleDescription(
    alreadyInSubject,
  );
  await expect(misread).toHaveAccessibleDescription(readUncertainly);

  await page.getByRole('button', { name: 'Begriff 1 entfernen' }).click();
  await expect(page.getByText('„Alkan“ entfernt.').first()).toBeVisible();
  await expect(submitButton(page, '9 Begriffe eintragen')).toBeEnabled();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(termFields(page).first()).toHaveValue('Alkan');
  await expect(termFields(page).first()).toBeFocused();
};

// A row with a term but no definition holds the save back.
const completeAnAddedRow = async (page: Page) => {
  await page.getByRole('button', { name: 'Begriff hinzufügen' }).click();
  const added = termFields(page).last();
  await expect(added).toBeFocused();
  await added.fill('Nonan');
  await added.press('Shift+Tab');
  const missing = 'Die Erklärung fehlt. Ergänze sie oder entferne die Zeile.';
  await expect(page.getByText(missing)).toBeVisible();
  await expect(definitionFields(page).last()).toHaveAccessibleDescription(
    missing,
  );
  await expect(
    page.getByText('Ergänze oder entferne die unvollständige Zeile.'),
  ).toBeVisible();
  await expect(submitButton(page, '11 Begriffe eintragen')).toHaveCount(0);
  await expect(submitButton(page, '10 Begriffe eintragen')).toBeDisabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page
    .getByRole('button', { name: '1 unvollständig – zum nächsten springen' })
    .click();
  const definition = definitionFields(page).last();
  await expect(definition).toBeFocused();
  await definition.fill('C₉H₂₀');
  await expect(submitButton(page, '11 Begriffe eintragen')).toBeEnabled();
  await expect(
    page.getByRole('button', {
      name: '1 unvollständig – zum nächsten springen',
    }),
  ).toHaveCount(0);
};

test('photographed notes are read, checked flag by flag and saved as terms', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({
    courses: [
      {
        kind: 'terms',
        name: 'Chemie',
        terms: [
          {
            term: 'Methan',
            definition: 'CH₄',
            keyPoints: ['CH₄'],
            progress: 'known',
          },
          {
            term: 'Wasserstoff',
            definition: 'Leichtestes chemisches Element, H',
            keyPoints: ['leichtestes Element'],
            progress: 'known',
          },
        ],
      },
    ],
  });
  const courseId = await database(courseIdOf(member.userId, 'Chemie'));

  const pageId = await readTheNotes(page, courseId);
  await followTheFlags(page);
  await completeAnAddedRow(page);

  // Ctrl+Enter saves from any field, and the subject opens.
  await termFields(page).last().press('Control+Enter');
  await expect(page).toHaveURL(`/courses/${courseId}`);
  const saved = await database(savedTerms(pageId));
  expect(saved.map(({ term }) => term)).toEqual(
    [
      'Alkan',
      'Butan',
      'Ethan',
      'Heptan',
      'Hexan',
      'Homologe Reihe',
      'Nonan',
      'Octan',
      'Pentan',
      'Propan',
      'Tridecan',
    ].sort(),
  );
  expect(saved.find(({ term }) => term === 'Tridecan')).toEqual({
    term: 'Tridecan',
    definition: 'C₁₃H₂₈',
  });
});
