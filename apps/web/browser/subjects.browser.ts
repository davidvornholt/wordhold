import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { word } from '../src/features/sample-data/content/sample-models';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { modelAnswers } from './fake-providers/script';
import { test } from './journey';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const termField = (page: Page) =>
  page.getByRole('textbox', { exact: true, name: 'Begriff' });
const definitionField = (page: Page) =>
  page.getByRole('textbox', { exact: true, name: 'Definition' });
const entryStatus = (page: Page) =>
  page.getByRole('status', { name: 'Status beim Eintragen eines Begriffs' });
const suggestButton = (page: Page) =>
  page.getByRole('button', { name: 'Definition vorschlagen' });

// A language course whose name the new subject must not take.
const englishCourse = {
  kind: 'language',
  name: 'English A2',
  targetLanguage: 'en',
  practisesRelatedWords: false,
  books: [
    {
      name: 'Green Line 2',
      units: [
        {
          name: 'Unit 1',
          words: [word('the harbour', 'der Hafen', 'known')],
        },
      ],
      words: [],
    },
  ],
} as const;

// Terms made up for this file, so the fake model's scripts match only its
// own requests.
const suggestedTerm = 'Oxidationsstufe';
// Short enough for one line on a phone, so only the hint could move the key.
const suggestedDefinition = 'Gedachte Ladung eines Atoms.';
const typedTerm = 'Elektronenpaarbindung';
// The fake model keeps its scripts for the whole run, so the definition
// whose key points it derives carries a mark of its own test run.
const newDefinition = () =>
  `Eine Bindung, bei der zwei Atome ein Elektronenpaar teilen (Notiz ${crypto.randomUUID().slice(0, 8)}).`;
const derivedPoints = [
  'Zwei Atome teilen ein Elektronenpaar.',
  'Es ist eine Bindung.',
  'Sie hält Moleküle zusammen.',
];
const correctedPoints = derivedPoints.slice(0, 2);

// A subject is named in a dialog, which refuses a name the overview already
// shows, and starts empty with only what a subject has: no books, no page
// photos, only notes.
const nameNewSubject = async (page: Page) => {
  const opener = page.getByRole('button', { name: 'Neues Fach' });
  await expect(opener).toHaveAttribute('aria-haspopup', 'dialog');
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Neues Fach' });
  const name = dialog.getByRole('textbox', { name: 'Name des Fachs' });
  const create = dialog.getByRole('button', { name: 'Fach anlegen' });
  await expect(name).toBeFocused();
  await expect(create).toBeDisabled();
  await name.fill('english a2');
  await create.click();
  await expect(dialog.getByRole('alert')).toHaveText(
    '„english a2“ gibt es auf der Übersicht bereits.',
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  await name.fill('Chemie');
  await create.click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Chemie' }),
  ).toBeVisible();
  await expect(page.getByText('Noch keine Begriffe')).toBeVisible();
  await expect(termField(page)).toHaveCount(0);
  await expect(
    page.getByRole('combobox', { name: 'Eintragen in' }),
  ).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Neues Buch' })).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Seite fotografieren' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: 'Notizen fotografieren' }),
  ).toBeVisible();
};

// A definition is offered only while its field is empty, and on a phone the
// suggestion fills the field without moving the key.
const takeSuggestedDefinition = async (page: Page) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole('button', { name: 'Begriff eintragen' }).click();
  const entry = page.getByRole('dialog', { name: 'Begriffe eintragen' });
  await expect(entry).toHaveAccessibleDescription('Eintragen in Chemie');
  await expect(termField(page)).toBeFocused();
  await expect(suggestButton(page)).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  await termField(page).fill(suggestedTerm);
  await definitionField(page).fill('Aufnahme von Elektronen.');
  await expect(suggestButton(page)).toHaveCount(0);
  await definitionField(page).fill('');
  const submit = entry.getByRole('button', { exact: true, name: 'Eintragen' });
  const before = await submit.boundingBox();
  await suggestButton(page).click();
  await expect(definitionField(page)).toHaveValue(suggestedDefinition);
  await expect(definitionField(page)).toBeFocused();
  await expect(
    page.getByText('KI-Vorschlag. Prüfe ihn vor dem Eintragen.'),
  ).toBeVisible();
  expect((await submit.boundingBox())?.y).toBe(before?.y);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.setViewportSize({ width: 1280, height: 720 });

  await definitionField(page).press('Enter');
  await expect(entryStatus(page)).toHaveText(`„${suggestedTerm}“ eingetragen.`);
  await expect(page.getByText('1 Begriff · 1 noch kennenlernen')).toBeVisible();
  await expect(
    page.getByRole('heading', { exact: true, level: 2, name: 'Begriffe' }),
  ).toBeVisible();
  await expect(termField(page)).toBeFocused();
  await expect(termField(page)).toHaveValue('');
  await expect(definitionField(page)).toHaveValue('');
  return { entry, submit };
};

// The next term follows; a repeat is pointed out and cannot be filed, so
// "Schließen" holds it until it is discarded.
const enterTermsAfterIt = async (
  page: Page,
  { entry, submit }: Awaited<ReturnType<typeof takeSuggestedDefinition>>,
  typedDefinition: string,
) => {
  await termField(page).fill(typedTerm);
  await definitionField(page).fill(typedDefinition);
  await submit.click();
  await expect(entryStatus(page)).toHaveText(`„${typedTerm}“ eingetragen.`);

  await termField(page).fill(suggestedTerm.toLowerCase());
  await expect(
    page.getByText(
      `„${suggestedTerm.toLowerCase()}“ ist schon als „${suggestedTerm}“ eingetragen.`,
    ),
  ).toBeVisible();
  await termField(page).fill(suggestedTerm);
  await definitionField(page).fill('Abgabe von Elektronen.');
  await expect(
    page.getByText(`„${suggestedTerm}“ ist schon eingetragen.`),
  ).toBeVisible();
  await expect(submit).toBeDisabled();
  await entry.getByRole('button', { name: 'Schließen' }).click();
  await expect(entryStatus(page)).toHaveText(
    'Dieser Begriff ist noch nicht eingetragen.',
  );
  await expect(termField(page)).toBeFocused();
  await entry.getByRole('button', { name: 'Verwerfen' }).click();
  await expect(
    page.getByRole('button', { name: 'Begriff eintragen' }),
  ).toBeFocused();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

// Key points are derived, corrected and checked before they are saved.
const editKeyPoints = async (page: Page, typedDefinition: string) => {
  const open = page.getByRole('button', { exact: true, name: typedTerm });
  await expect(open).toHaveAttribute('aria-haspopup', 'dialog');
  await open.click();
  const term = page.getByRole('dialog', { name: typedTerm });
  await expect(term).toContainText('Begriff → Definition');
  await expect(term.getByText(typedDefinition)).toBeVisible();
  await expect(
    term.getByText(
      'Noch keine Kernpunkte. Sie werden spätestens bei der ersten Abfrage bestimmt.',
    ),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  // Saving the term asked for its key points too, and the model, without a
  // script then, did not answer. Now it does.
  await modelAnswers(typedDefinition, { keyPoints: derivedPoints });
  await term.getByRole('button', { name: 'Kernpunkte bestimmen' }).click();
  const points = term.getByRole('list');
  await expect(points.getByRole('listitem')).toHaveText(derivedPoints);
  await expect(term.getByText('Kernpunkte', { exact: true })).toBeVisible();

  await term.getByRole('button', { name: 'Kernpunkte bearbeiten' }).click();
  const editor = term.getByRole('textbox', {
    name: 'Kernpunkte, einer pro Zeile',
  });
  await expect(editor).toBeFocused();
  await editor.fill('  \n');
  await term.getByRole('button', { name: 'Speichern' }).click();
  await expect(term.getByRole('alert')).toHaveText(
    'Trag mindestens einen Kernpunkt ein.',
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await editor.fill(`${correctedPoints.join('\n\n')}\n`);
  await term.getByRole('button', { name: 'Speichern' }).click();
  await expect(points.getByRole('listitem')).toHaveText(correctedPoints);
  await expect(
    term.getByRole('button', { name: 'Kernpunkte bearbeiten' }),
  ).toBeVisible();

  await term.getByRole('button', { name: 'Schließen' }).click();
  await expect(term).toBeHidden();
  await expect(open).toBeFocused();
  // The saved points come back from the server, not from the closed dialog.
  await page.reload();
  await page.getByRole('button', { exact: true, name: typedTerm }).click();
  await expect(points.getByRole('listitem')).toHaveText(correctedPoints);
  await term.getByRole('button', { name: 'Schließen' }).click();
};

// A subject is renamed in its settings, apart from the other courses, and
// has no directions to choose.
const renameSubject = async (page: Page) => {
  await page.getByRole('link', { name: 'Einstellungen' }).click();
  const name = page.getByRole('textbox', { name: 'Name des Fachs' });
  await expect(name).toHaveValue('Chemie');
  await expect(
    page.getByRole('group', { name: 'Regelmäßige Abfragerichtungen' }),
  ).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  const rename = page.getByRole('button', { name: 'Umbenennen' });
  const status = page.getByRole('status', {
    name: 'Status beim Umbenennen des Fachs',
  });
  await name.fill('English A2');
  await rename.click();
  await expect(status).toHaveText(
    '„English A2“ gibt es auf der Übersicht bereits.',
  );
  await name.fill('Allgemeine Chemie');
  await rename.click();
  await expect(status).toHaveText('Umbenannt in Allgemeine Chemie.');
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Allgemeine Chemie: Einstellungen',
    }),
  ).toBeVisible();
};

test('a new subject is named, takes its first terms and is renamed', async ({
  page,
  signUp,
}) => {
  await signUp({ courses: [englishCourse] });
  await modelAnswers(suggestedTerm, { definition: suggestedDefinition });
  await nameNewSubject(page);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  const typedDefinition = newDefinition();
  await enterTermsAfterIt(
    page,
    await takeSuggestedDefinition(page),
    typedDefinition,
  );
  await editKeyPoints(page, typedDefinition);
  await renameSubject(page);
});
