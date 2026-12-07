import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import {
  luther1912Psalm23,
  moduleFolder,
} from '../src/features/bibles/services/mysword-module-fixture';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { test } from './journey';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// John 3:16 from the Luther Bible of 1912, which is in the public domain.
const verse =
  'Also hat Gott die Welt geliebt, daß er seinen eingeborenen Sohn gab, auf daß alle, die an ihn glauben, nicht verloren werden, sondern das ewige Leben haben.';
const john = 43;

// Small Bibles in the MySword format, written as SQLite files the way
// MySword writes them: Psalm 23 and John 3:16 from Luther's, and one verse
// of the King James Version.
const bibleFiles = () => {
  const folder = moduleFolder('wordhold-browser-bibles-');
  const luther = folder.write('LUT1912', {
    details: [
      ['Title', 'Lutherbibel 1912'],
      ['Abbreviation', 'LUT1912'],
    ],
    verses: [...luther1912Psalm23, [john, 3, 16, verse]],
  });
  const kingJames = folder.write('KJV', {
    details: [
      ['Title', 'KJV'],
      ['Abbreviation', 'KJV'],
    ],
    verses: [
      [
        john,
        3,
        16,
        'For God so loved the world, that he gave his only begotten Son.',
      ],
    ],
  });
  folder.remove();
  return { luther, kingJames };
};

const bibleUpload = (name: string, bytes: Uint8Array) => ({
  name,
  mimeType: 'application/octet-stream',
  buffer: Buffer.from(bytes),
});

const entryDialog = (page: Page) => {
  const dialog = page.getByRole('dialog', { name: 'Texte eintragen' });
  return {
    dialog,
    title: dialog.getByRole('textbox', { exact: true, name: 'Titel' }),
    text: dialog.getByRole('textbox', { exact: true, name: 'Text' }),
    status: dialog.getByRole('status', {
      name: 'Status beim Eintragen eines Texts',
    }),
    save: dialog.getByRole('button', { exact: true, name: 'Eintragen' }),
  };
};

const bibleLibrary = (page: Page) => {
  const bibles = page.getByRole('region', { name: 'Bibeln' });
  return {
    bibles,
    status: bibles.getByRole('status', {
      name: 'Status beim Hochladen und Entfernen von Bibeln',
    }),
    file: bibles.getByLabel('Bibel im MySword-Format'),
    upload: bibles.getByRole('button', { name: 'Hochladen' }),
    heading: bibles.getByRole('heading', { name: 'Bibeln' }),
  };
};

const createCollection = async (page: Page) => {
  await page.getByRole('button', { name: 'Neue Sammlung' }).click();
  const create = page.getByRole('dialog', { name: 'Neue Sammlung' });
  const name = create.getByRole('textbox', { name: 'Name der Sammlung' });
  await expect(name).toBeFocused();
  await name.fill('Bibelverse');
  await create.getByRole('button', { name: 'Sammlung anlegen' }).click();
  await expect(page.getByText('Noch keine Texte')).toBeVisible();
};

// A typed text keeps its lines, and the next text follows. A title without
// its text is held, not dropped, until it is discarded.
const typeText = async (page: Page) => {
  await page.getByRole('button', { name: 'Text eintragen' }).click();
  const { dialog, title, text, status, save } = entryDialog(page);
  await expect(title).toBeFocused();
  await title.fill('Psalm 23,1');
  await text.fill('Der HERR ist mein Hirte;');
  // Enter starts a new line, since verses and poems keep theirs.
  await text.press('Enter');
  await text.pressSequentially('mir wird nichts mangeln.');
  await expect(text).toHaveValue(
    'Der HERR ist mein Hirte;\nmir wird nichts mangeln.',
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await save.click();
  await expect(status).toHaveText('„Psalm 23,1“ eingetragen.');
  await expect(page.getByText('1 Text · 1 noch kennenlernen')).toBeVisible();
  await expect(title).toBeFocused();
  await title.fill('psalm 23,1');
  await expect(
    dialog.getByText('„psalm 23,1“ ist schon als „Psalm 23,1“ eingetragen.'),
  ).toBeVisible();

  await dialog.getByRole('button', { name: 'Schließen' }).click();
  await expect(status).toHaveText('Dieser Text ist noch nicht eingetragen.');
  await expect(text).toBeFocused();
  await dialog.getByRole('button', { name: 'Verwerfen' }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Texte' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { exact: true, name: 'Psalm 23,1' }),
  ).toBeVisible();
};

// The collection's settings say how a recited text counts, and take a
// Bible, but not any other file.
const uploadBible = async (page: Page, luther: Uint8Array) => {
  await page.getByRole('link', { name: 'Einstellungen' }).click();
  await expect(
    page.getByText('Mit bis zu einem Fehler pro zehn Wörter zählt er noch'),
  ).toBeVisible();
  const { bibles, status, file, upload } = bibleLibrary(page);
  await expect(upload).toBeDisabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await file.setInputFiles({
    name: 'Notizen.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Am Anfang'),
  });
  await upload.click();
  await expect(status).toHaveText(
    'Die Datei ist keine MySword-Bibel. Lade eine Datei hoch, deren Name auf „.bbl.mybible“ endet.',
  );
  await file.setInputFiles(bibleUpload('LUT1912.bbl.mybible', luther));
  await upload.click();
  await expect(status).toHaveText('LUT1912 hochgeladen: 7 Verse.');
  await expect(bibles.getByText('Lutherbibel 1912 · 7 Verse')).toBeVisible();
  await expect(upload).toBeDisabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

// A passage the Bible does not hold is explained. A reference typed as the
// title is looked up, read and saved; Enter looks it up while the text is
// still empty.
const lookUpPassages = async (page: Page) => {
  await page.getByRole('link', { name: 'Bibelverse' }).click();
  await page.getByRole('button', { name: 'Text eintragen' }).click();
  const { dialog, title, text, status, save } = entryDialog(page);
  const lookUp = dialog.getByRole('button', {
    name: 'In LUT1912 nachschlagen',
  });
  await expect(lookUp).toBeDisabled();
  await title.fill('Ps 23,5-8');
  await lookUp.click();
  await expect(status).toHaveText('Psalm 23 hat in LUT1912 nur 6 Verse.');
  await expect(title).toBeFocused();
  await expect(title).toHaveValue('Ps 23,5-8');

  await title.fill('joh 3,16');
  await title.press('Enter');
  await expect(title).toHaveValue('Johannes 3,16');
  await expect(text).toHaveValue(verse);
  await expect(status).toHaveText(
    '„Johannes 3,16“ nachgeschlagen. Lies den Text durch und trag ihn ein.',
  );
  await expect(save).toBeFocused();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await save.press('Enter');
  await expect(status).toHaveText('„Johannes 3,16“ eingetragen.');
  await expect(title).toBeFocused();
  await expect(title).toHaveValue('');
  await dialog.getByRole('button', { name: 'Schließen' }).click();
  await expect(
    page.getByRole('button', { exact: true, name: 'Johannes 3,16' }),
  ).toBeVisible();
};

// Bibles are removed in the settings again. Focus goes back to a kept
// Bible's button, and to the list's heading once a Bible is gone.
const removeBibles = async (page: Page, kingJames: Uint8Array) => {
  await page.getByRole('link', { name: 'Einstellungen' }).click();
  const { bibles, status, file, upload, heading } = bibleLibrary(page);
  await file.setInputFiles(bibleUpload('KJV.bbl.mybible', kingJames));
  await upload.click();
  await expect(status).toHaveText('KJV hochgeladen: 1 Vers.');
  await bibles.getByRole('button', { name: 'KJV entfernen' }).click();
  await page
    .getByRole('dialog', { name: 'KJV entfernen?' })
    .getByRole('button', { name: 'Entfernen' })
    .click();
  await expect(status).toHaveText('KJV entfernt.');
  await expect(heading).toBeFocused();

  const removeLuther = bibles.getByRole('button', {
    name: 'LUT1912 entfernen',
  });
  await removeLuther.click();
  const confirm = page.getByRole('dialog', { name: 'LUT1912 entfernen?' });
  await expect(
    confirm.getByText(
      'Die Bibel wird gelöscht. Texte, die du aus ihr eingetragen hast, bleiben in deinen Sammlungen.',
    ),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await confirm.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(removeLuther).toBeFocused();
  await removeLuther.click();
  await confirm.getByRole('button', { name: 'Entfernen' }).click();
  await expect(status).toHaveText('LUT1912 entfernt.');
  await expect(bibles.getByText('Lutherbibel 1912')).toHaveCount(0);
  await expect(heading).toBeFocused();

  // The looked-up text stays in the collection.
  await page.getByRole('link', { name: 'Bibelverse' }).click();
  await expect(
    page.getByRole('button', { exact: true, name: 'Johannes 3,16' }),
  ).toBeVisible();
};

test('a new collection takes texts typed and looked up in an uploaded Bible', async ({
  page,
  signUp,
}) => {
  const { luther, kingJames } = bibleFiles();
  await signUp();
  await createCollection(page);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await typeText(page);
  await uploadBible(page, luther);
  await lookUpPassages(page);
  await removeBibles(page, kingJames);
});
