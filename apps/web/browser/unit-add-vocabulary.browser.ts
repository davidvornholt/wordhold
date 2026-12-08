import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { word } from '../src/features/sample-data/content/sample-models';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { modelAnswers, speechFails } from './fake-providers/script';
import { test } from './journey';
import {
  bookName,
  englishCourse,
  holdServerCalls,
  openUnit,
  unitName,
} from './new-vocabulary';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// The words are unusual on purpose: the fake model and speech are shared
// with tests running at the same time, which script answers for words of
// their own.
const filedPeregrination = /peregrination.*die Wanderschaft/u;
const filedArchipelago = /archipelago.*der Archipel/u;

const status = (page: Page) =>
  page.getByRole('status', { name: 'Status beim Eintragen einer Vokabel' });
// Exact names: the direction progress bars are also labelled with "Englisch".
const targetField = (page: Page) =>
  page.getByRole('textbox', { exact: true, name: 'Englisch' });
const nativeField = (page: Page) =>
  page.getByRole('textbox', { exact: true, name: 'Deutsch' });
const entryDialog = (page: Page) =>
  page.getByRole('dialog', { name: 'Vokabeln eintragen' });
const filedEntries = (page: Page, heading: string) =>
  entryDialog(page)
    .getByRole('region', { name: heading })
    .getByRole('listitem');
// The card in the dialog and the button that opens it.
const card = (page: Page) => ({
  opener: page.getByRole('button', { name: 'Vokabel eintragen' }),
  target: targetField(page),
  native: nativeField(page),
  submit: page.getByRole('button', { exact: true, name: 'Eintragen' }),
  close: entryDialog(page).getByRole('button', { name: 'Schließen' }),
  discard: entryDialog(page).getByRole('button', { name: 'Verwerfen' }),
});

// Words are filed one after another into the unit behind the dialog; a
// repeated word is pointed out before it is sent.
const fileWordsInTurn = async (page: Page) => {
  const { target, native, submit } = card(page);
  await expect(target).toBeFocused();
  // The dialog covers the unit's page, so it names where the words go.
  await expect(entryDialog(page)).toHaveAccessibleDescription(
    `Eintragen in ${bookName} · ${unitName}`,
  );
  await expect(submit).toBeDisabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  await target.fill('peregrination');
  await native.fill('die Wanderschaft');
  await expect(submit).toBeEnabled();
  await native.press('Enter');
  await expect(status(page)).toHaveText('„peregrination“ eingetragen.');
  await expect(target).toBeFocused();
  await expect(target).toHaveValue('');
  await expect(native).toHaveValue('');
  // The word lands in the unit behind the dialog, which now lists words.
  await expect(
    page.getByRole('heading', { exact: true, name: 'Vokabeln' }),
  ).toBeVisible();
  await expect(page.getByLabel('Vokabel suchen')).toBeVisible();
  await expect(
    page
      .getByRole('listitem')
      .filter({ has: page.getByLabel('peregrination auswählen') }),
  ).toContainText('die Wanderschaft');
  await expect(filedEntries(page, '1 Vokabel eingetragen')).toHaveText([
    filedPeregrination,
  ]);
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  // Enter in a complete first field moves on to the second.
  await target.fill('archipelago');
  await target.press('Enter');
  await expect(native).toBeFocused();
  await native.fill('der Archipel');
  await native.press('Enter');
  await expect(status(page)).toHaveText('„archipelago“ eingetragen.');
  await expect(filedEntries(page, '2 Vokabeln eingetragen')).toHaveText([
    filedArchipelago,
    filedPeregrination,
  ]);

  // A repeated word is pointed out before it is sent.
  await target.fill('archipelago');
  await native.fill('die Inselgruppe');
  await expect(
    page.getByText(`„archipelago“ ist schon in ${bookName} · ${unitName}.`),
  ).toBeVisible();
  await expect(submit).toBeDisabled();
  await target.fill('Archipelago');
  await expect(
    page.getByText(
      `„Archipelago“ ist schon in ${bookName} · ${unitName}, mit anderer Schreibweise oder anderem Beispielsatz.`,
    ),
  ).toBeVisible();
  await expect(submit).toBeEnabled();
};

const holdUnfiledWords = async (page: Page) => {
  const { opener, target, native, submit, close, discard } = card(page);
  // "Schließen" never files: a complete word is held until it is filed.
  await target.fill('lagoon');
  await native.fill('die Lagune');
  await close.click();
  await expect(entryDialog(page)).toBeVisible();
  await expect(status(page)).toHaveText(
    'Diese Vokabel ist noch nicht eingetragen.',
  );
  await expect(submit).toBeFocused();
  await expect(page.getByLabel('lagoon auswählen')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(status(page)).toHaveText('„lagoon“ eingetragen.');
  await expect(page.getByLabel('lagoon auswählen')).toBeVisible();

  // A half-typed word is held until it is completed or discarded.
  await target.fill('reef');
  await close.click();
  await expect(status(page)).toHaveText(
    'Diese Vokabel ist noch nicht eingetragen.',
  );
  await expect(native).toBeFocused();
  await expect(discard).toBeVisible();
  await expect(close).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  // Writing on the card takes the hold back.
  await native.fill('das');
  await expect(close).toBeVisible();
  await native.fill('');
  // Escape asks the same way.
  await page.keyboard.press('Escape');
  await expect(entryDialog(page)).toBeVisible();
  await expect(discard).toBeVisible();
  await discard.click();
  await expect(entryDialog(page)).toBeHidden();
  await expect(page.getByLabel('reef auswählen')).toHaveCount(0);
  // The empty state's button is gone, so focus lands on the one that
  // replaced it.
  await expect(opener).toBeFocused();
};

const closeWithEscape = async (page: Page) => {
  const { opener, target, native, submit } = card(page);
  // Escape closes a blank card at once, and a second Escape discards a held
  // word.
  await opener.click();
  await expect(target).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(entryDialog(page)).toBeHidden();
  await opener.click();
  await target.fill('reef');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(entryDialog(page)).toBeHidden();
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(target).toBeFocused();
  await expect(target).toHaveValue('');
  await expect(status(page)).toHaveText('');

  // A missing pronunciation is reported without losing the word.
  await speechFails('taciturnity');
  await target.fill('taciturnity');
  await native.fill('die Schweigsamkeit');
  await submit.click();
  await expect(status(page)).toHaveText(
    '„taciturnity“ eingetragen. Die Aussprache konnte nicht erzeugt werden.',
  );
  await expect(page.getByLabel('taciturnity auswählen')).toBeVisible();
};

const secondEscapeWhileFiling = async (page: Page) => {
  const { opener, target, native } = card(page);
  // Pressing Escape is no user activation, so the browser closes the dialog
  // on a second Escape right after the first, whatever the page does (see
  // Modal). The next opening must still start from a blank card.
  const filing = await holdServerCalls(
    page,
    (body) => body.includes('"atoll"') && body.includes('"nativeText"'),
  );
  await target.fill('atoll');
  await native.fill('das Atoll');
  await native.press('Enter');
  await expect(status(page)).toHaveText('„atoll“ wird eingetragen …');
  // Until the browser moves focus off the disabled field, a key pressed
  // there goes nowhere.
  await expect(native).not.toBeFocused();
  // Playwright reads the page with a user gesture, which would let the page
  // hold the second Escape back too. So the page notes whether the dialog is
  // still open after each Escape, and the test reads that afterwards.
  const openAfterEscapes = await entryDialog(page).evaluateHandle(
    (dialog: HTMLDialogElement) => {
      const open: Array<boolean> = [];
      document.addEventListener('keyup', () => open.push(dialog.open));
      return open;
    },
  );
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(entryDialog(page)).toBeHidden();
  expect(await openAfterEscapes.jsonValue()).toEqual([true, false]);
  expect(filing.held()).toBe(1);
  await filing.release();
  await expect(opener).toBeFocused();
  await expect(page.getByLabel('atoll auswählen')).toBeVisible();
  await opener.click();
  await expect(target).toBeFocused();
  await expect(target).toHaveValue('');
  await expect(native).toHaveValue('');
  await expect(status(page)).toHaveText('');
};

test('an empty unit takes typed vocabulary one word after another', async ({
  page,
  signUp,
}) => {
  await signUp({ courses: [englishCourse({ [unitName]: [] })] });
  await openUnit(page);
  // Typing is offered next to photographing a page.
  await expect(
    page.getByRole('heading', { name: 'Vokabeln hinzufügen' }),
  ).toBeVisible();
  const { opener } = card(page);
  await expect(opener).toHaveCount(1);
  await expect(opener).toHaveAttribute('aria-haspopup', 'dialog');
  await expect(targetField(page)).toHaveCount(0);
  await opener.click();
  await fileWordsInTurn(page);
  await holdUnfiledWords(page);
  await closeWithEscape(page);
  await secondEscapeWhileFiling(page);
});

test('the model proposes a missing translation and an example sentence', async ({
  page,
  signUp,
}) => {
  await signUp({
    courses: [
      englishCourse({ [unitName]: [word('memory', 'die Erinnerung', 'due')] }),
    ],
  });
  await openUnit(page);
  await page.getByRole('button', { name: 'Vokabel eintragen' }).click();
  const target = targetField(page);
  const native = nativeField(page);
  const submit = page.getByRole('button', { exact: true, name: 'Eintragen' });
  const suggest = page.getByRole('button', { name: 'Übersetzung vorschlagen' });
  const generate = page.getByRole('button', { name: 'Beispielsatz erzeugen' });
  const proposal = page.getByText('KI-Vorschlag. Prüfe ihn vor dem Eintragen.');
  await expect(suggest).toHaveCount(0);
  await expect(generate).toBeDisabled();

  // The missing side is proposed, on a phone without moving the key.
  await modelAnswers('sojourn', { translation: 'der Aufenthalt' });
  await page.setViewportSize({ width: 360, height: 800 });
  await target.fill('sojourn');
  const keyPlace = await submit.boundingBox();
  await suggest.click();
  await expect(native).toHaveValue('der Aufenthalt');
  await expect(native).toBeFocused();
  await expect(proposal).toBeVisible();
  expect((await submit.boundingBox())?.y).toBe(keyPlace?.y);
  await expect(suggest).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await native.fill('die Rast');
  await expect(page.getByText('KI-Vorschlag')).toHaveCount(0);
  await native.fill('der Aufenthalt');

  // A generated example sentence can be cleared and written anew.
  await modelAnswers('sojourn', {
    sentences: [
      {
        target: 'Our sojourn by the lake was short.',
        native: 'Unser Aufenthalt am See war kurz.',
      },
    ],
  });
  await expect(generate).toBeEnabled();
  await generate.click();
  const sentence = page.getByLabel('Beispielsatz (optional)');
  const translation = page.getByLabel(
    'Deutsche Übersetzung des Beispielsatzes',
  );
  await expect(translation).toBeFocused();
  await expect(sentence).toHaveValue('Our sojourn by the lake was short.');
  await expect(translation).toHaveValue('Unser Aufenthalt am See war kurz.');
  await expect(
    page.getByText(
      'Mit KI erzeugt. Prüfe Satz und Übersetzung vor dem Eintragen.',
    ),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await sentence.press('ControlOrMeta+A');
  await sentence.press('Backspace');
  await expect(sentence).toBeFocused();
  // A sentence written anew is translated anew when it is left.
  await modelAnswers('The sojourn took all day', {
    native: 'Der Aufenthalt dauerte den ganzen Tag.',
  });
  await page.keyboard.type('The sojourn took all day.');
  await sentence.press('Tab');
  await expect(translation).toHaveValue(
    'Der Aufenthalt dauerte den ganzen Tag.',
  );
  await submit.click();
  await expect(status(page)).toHaveText('„sojourn“ eingetragen.');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { exact: true, name: 'sojourn' }).click();
  await expect(
    page
      .getByRole('dialog', { name: 'sojourn' })
      .getByText('The sojourn took all day.'),
  ).toBeVisible();
  await page.keyboard.press('Escape');

  // From German, the proposal fills the English side; an example sentence
  // is offered until one is written.
  await page.getByRole('button', { name: 'Vokabel eintragen' }).click();
  await modelAnswers('die Ruhepause', { translation: 'the break' });
  await native.fill('die Ruhepause');
  await suggest.click();
  await expect(target).toHaveValue('the break');
  await expect(target).toBeFocused();
  await expect(sentence).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Beispielsatz selbst schreiben' })
    .click();
  await expect(sentence).toBeFocused();
  await sentence.fill('We took a break after lunch.');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
});
