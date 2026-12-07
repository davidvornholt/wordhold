import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { modelAnswers } from './fake-providers/script';
import { test } from './journey';
import {
  addUnit,
  chosen,
  filing,
  importedEntries,
  ledgerRows,
  openMemoryPage,
  textbookCourse,
  unitPicker,
  writeReadPage,
} from './page-readings';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const unitThree = /^Unit 3 /u;
const unitFour = /^Unit 4 /u;

// Sentences made up for this file, so the fake model's scripts match only
// its own requests.
const olderRewrite = 'An older rewrite of my Tresco memory.';
const latestRewrite = 'The latest rewrite of my Tresco memory.';
const latestTranslation = 'Neueste Fassung meiner Erinnerung an Tresco.';

// A rewrite blurred while an older one is still being translated gets the
// translation of the latest sentence only, and a translation the learner
// clears stays empty. The model answers the older request first.
const rewriteTheExampleTwice = async (page: Page) => {
  await modelAnswers(
    olderRewrite,
    { native: 'Ältere Fassung.' },
    {
      delayMs: 1000,
    },
  );
  await modelAnswers(
    latestRewrite,
    { native: latestTranslation },
    {
      delayMs: 3000,
    },
  );
  const memoryRow = ledgerRows(page).first();
  const sentence = memoryRow.getByLabel('Beispielsatz', { exact: true });
  const translation = memoryRow.getByLabel(
    'Deutsche Übersetzung des Beispielsatzes',
  );
  const olderTranslated = page.waitForResponse(
    (response) =>
      response.request().postData()?.includes(olderRewrite) === true,
  );
  await sentence.fill(olderRewrite);
  await sentence.blur();
  await expect(translation).toBeDisabled();
  await sentence.fill(latestRewrite);
  await sentence.blur();
  await olderTranslated;
  await expect(translation).toHaveValue('');
  await expect(translation).toBeDisabled();
  await expect(translation).toHaveValue(latestTranslation);
  await expect(translation).toBeEnabled();
  await translation.fill('');
  await translation.blur();
  await expect(translation).toHaveValue('');
};

test('a page without a unit heading goes to the latest unit, and a later entry to the next', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({ courses: [textbookCourse()] });
  await database(
    addUnit({
      ownerId: member.userId,
      bookName: 'Green Line 3',
      unitName: 'Ohne Einheit',
      holding: true,
    }),
  );
  const pageId = await openMemoryPage(page, database, member.userId);

  // The latest real unit, never the holding unit after it, takes the page,
  // and nothing but the holding unit follows it.
  await expect(chosen(unitPicker(page))).toHaveText(unitThree);
  await page.getByRole('button', { name: 'Eintrag hinzufügen' }).click();
  await expect(page.getByLabel('Englisch').last()).toBeFocused();
  const splitAtTwo = page.getByRole('button', {
    name: 'Andere Einheit ab Eintrag 2',
  });
  await splitAtTwo.click();
  await expect(unitPicker(page, 'Einheit ab Eintrag 2')).toHaveValue('new');
  await page
    .getByRole('button', { name: 'Einheitenwechsel ab Eintrag 2 aufheben' })
    .click();

  // From an earlier unit, the page moves on to the book's next one.
  await unitPicker(page).selectOption({ label: 'Unit 2 (1 Vokabel)' });
  await page.getByLabel('Englisch').last().fill('to remember');
  await page
    .getByLabel('Deutsch', { exact: true })
    .last()
    .fill('sich erinnern');
  await splitAtTwo.click();
  await expect(chosen(unitPicker(page, 'Einheit ab Eintrag 2'))).toHaveText(
    unitThree,
  );

  await rewriteTheExampleTwice(page);

  // Synonyms and opposites open on request.
  const memoryRow = ledgerRows(page).first();
  const synonyms = memoryRow.getByLabel('Synonyme', { exact: true });
  await expect(synonyms).toHaveCount(0);
  await memoryRow
    .getByRole('button', { name: '+ Synonyme, Gegenteile' })
    .click();
  await expect(synonyms).toBeFocused();
  await synonyms.fill('recollection, remembrance');
  await memoryRow.getByLabel('Gegenteile', { exact: true }).fill('oblivion');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  await page.getByRole('button', { name: '2 Einträge importieren' }).click();
  await expect(page).toHaveURL('/');
  const imported = await database(importedEntries(pageId));
  expect(filing(imported)).toEqual({
    memory: 'Green Line 3 · Unit 2',
    'to remember': 'Green Line 3 · Unit 3',
  });
  expect(imported.find(({ targetText }) => targetText === 'memory')).toEqual(
    expect.objectContaining({
      synonyms: ['recollection', 'remembrance'],
      antonyms: ['oblivion'],
    }),
  );
});

test('an unread or emptied page imports nothing, and a new unit is named and imported only on Ctrl+Enter', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({ courses: [textbookCourse()] });

  // A page whose reading failed offers to read it again instead of entries.
  const unreadPageId = await database(
    writeReadPage({
      ownerId: member.userId,
      courseName: 'Englisch',
      reading: null,
    }),
  );
  await page.goto(`/pages/${unreadPageId}/verify`);
  await expect(
    page.getByRole('img', { name: 'Fotografierte Vokabelseite' }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Die Seite wurde noch nicht ausgelesen oder das Auslesen ist fehlgeschlagen.',
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Erneut auslesen' }),
  ).toBeEnabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  const importRequests: Array<string> = [];
  page.on('request', (request) => {
    if (request.postData()?.includes('"entries"') === true) {
      importRequests.push(request.url());
    }
  });
  const pageId = await openMemoryPage(page, database, member.userId);

  // Removing every entry leaves the cursor on adding one, and nothing is
  // left to import.
  await page.getByRole('button', { name: 'Eintrag 1 entfernen' }).click();
  await expect(ledgerRows(page)).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Eintrag hinzufügen' }),
  ).toBeFocused();
  await expect(
    page.getByText('Diese Seite hat noch keine Einträge.'),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Seite abschließen' }),
  ).toBeDisabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(ledgerRows(page)).toHaveCount(1);

  // A new unit needs its name. Enter in a field never imports; Ctrl+Enter
  // does.
  await unitPicker(page).selectOption('new');
  const name = page.getByLabel('Name der Einheit');
  const submit = page.getByRole('button', { name: '1 Eintrag importieren' });
  await expect(name).toHaveAttribute('required', '');
  await expect(submit).toBeDisabled();
  await name.fill('Unit 4');
  await expect(submit).toBeEnabled();
  await expect(submit).toHaveAttribute(
    'aria-keyshortcuts',
    'Control+Enter Meta+Enter',
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await name.press('Enter');
  // A round trip through the page lets a request that Enter started reach
  // the test before it checks that there is none.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(resolve)),
  );
  expect(importRequests).toEqual([]);
  await expect(submit).toHaveText('1 Eintrag importieren');
  await name.press('Control+Enter');
  await expect(page).toHaveURL('/');
  expect(importRequests).toHaveLength(1);
  expect(filing(await database(importedEntries(pageId)))).toEqual({
    memory: 'Green Line 3 · Unit 4',
  });
});

const actionIsRejected = (action: Promise<unknown>): Promise<boolean> =>
  action.then(
    () => false,
    () => true,
  );

// The import is held on its way to the server, to see the page while it
// runs: every control is frozen and a second submit sends nothing.
const importWhileFrozen = async (page: Page) => {
  const importRequests: Array<string> = [];
  let releaseImport: () => void = () => undefined;
  const importHeld = new Promise<void>((resolve) => {
    releaseImport = resolve;
  });
  await page.route('**/*', async (route) => {
    if (route.request().postData()?.includes('"entries"') !== true) {
      await route.fallback();
      return;
    }
    importRequests.push(route.request().url());
    await importHeld;
    await route.continue();
  });
  const target = page.getByLabel('Englisch');
  const add = page.getByRole('button', { name: 'Eintrag hinzufügen' });
  const remove = page.getByRole('button', { name: 'Eintrag 1 entfernen' });
  await page.getByRole('button', { name: '1 Eintrag importieren' }).click();
  await Promise.all(
    [
      target,
      page.getByLabel('Buch', { exact: true }),
      unitPicker(page),
      add,
      remove,
    ].map((control) => expect(control).toBeDisabled()),
  );
  expect(await actionIsRejected(target.fill('changed', { timeout: 250 }))).toBe(
    true,
  );
  expect(await actionIsRejected(add.click({ timeout: 250 }))).toBe(true);
  expect(await actionIsRejected(remove.click({ timeout: 250 }))).toBe(true);
  await page.locator('form').evaluate((form: HTMLFormElement) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  expect(importRequests).toHaveLength(1);
  releaseImport();
  await expect(page).toHaveURL('/');
  expect(importRequests).toHaveLength(1);
};

test('a rejected import unlocks the page, and a running import freezes it', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({ courses: [textbookCourse()] });
  const emptyUnitId = await database(
    addUnit({
      ownerId: member.userId,
      bookName: 'Green Line 3',
      unitName: 'Unit 4',
    }),
  );
  const pageId = await openMemoryPage(page, database, member.userId);
  await expect(chosen(unitPicker(page))).toHaveText(unitFour);

  // The unit is deleted elsewhere while the page is open, so the server
  // rejects the import, and the page can be fixed and sent again.
  await database(
    Effect.gen(function* () {
      const sql = yield* Database;
      yield* sql`delete from units where id = ${emptyUnitId}`;
    }),
  );
  const target = page.getByLabel('Englisch');
  await target.fill('memories');
  await page.getByRole('button', { name: '1 Eintrag importieren' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Diese Einheit gibt es in diesem Buch nicht mehr. Lade die Seite neu.',
  );
  await expect(unitPicker(page)).toBeEnabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  await unitPicker(page).selectOption({ label: 'Unit 3 (1 Vokabel)' });
  await target.fill('a fond memory');
  await page.getByRole('button', { name: 'Eintrag hinzufügen' }).click();
  await page.getByRole('button', { name: 'Eintrag 2 entfernen' }).click();
  await expect(ledgerRows(page)).toHaveCount(1);

  await importWhileFrozen(page);
  expect(filing(await database(importedEntries(pageId)))).toEqual({
    'a fond memory': 'Green Line 3 · Unit 3',
  });
});
