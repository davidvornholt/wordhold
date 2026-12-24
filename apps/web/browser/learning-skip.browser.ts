import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import { word } from '../src/features/sample-data/content/sample-models';
import { test } from './journey';
import {
  courseName,
  englishCourse,
  entryIds,
  holdServerCalls,
  introducedCards,
  unitName,
} from './new-vocabulary';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const skipAction = /^Kennenlernen überspringen/u;
const reopenAction = /^Wieder kennenlernen/u;
const undoAction = /^Rückgängig/u;
const studyActionPattern = /^Auswahl /u;
const ready = 'Bereit für die erste Übung';
const unmet = 'Noch nicht kennengelernt';
const waiting = 'Wird abgefragt, sobald die Vokabel kennengelernt ist';

const openVocabularyList = async (page: Page) => {
  await page.getByRole('link', { exact: true, name: courseName }).click();
  await page.getByRole('link', { name: 'Vokabelliste' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Vokabelliste' }),
  ).toBeVisible();
};

const openSkipDialog = async (page: Page) => {
  await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
  const item = page.getByRole('menuitem', {
    exact: true,
    name: 'Kennenlernen überspringen',
  });
  await expect(item).toHaveAttribute('aria-haspopup', 'dialog');
  await item.click();
  return page.getByRole('dialog', { name: 'Kennenlernen überspringen' });
};

// A word met one way round only: its card into German is still open.
const reopenIntoGerman = (entryId: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    yield* sql`update cards set introduced_at = null
      where entry_id = ${entryId} and direction = 'to_native'`;
  });

test('a word skips and reopens its learning pass one direction at a time', async ({
  page,
  signUp,
  database,
}) => {
  const { userId } = await signUp({
    courses: [
      englishCourse(
        {
          [unitName]: [
            word('memory', 'die Erinnerung', 'unmet'),
            word('the referee', 'der Schiedsrichter', 'met'),
            word('the goal', 'das Tor', 'due'),
            word('happy', 'glücklich', 'unmet', {
              related: { synonyms: ['glad'], antonyms: ['sad'] },
            }),
          ],
        },
        { practisesRelatedWords: true },
      ),
    ],
  });
  await openVocabularyList(page);

  // A practised direction keeps its schedule, so it has nothing to skip.
  await page.getByRole('button', { exact: true, name: 'the goal' }).click();
  const goal = page.getByRole('dialog', { name: 'the goal' });
  await expect(goal.getByRole('button', { name: skipAction })).toHaveCount(0);
  await expect(goal.getByRole('button', { name: reopenAction })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { exact: true, name: 'memory' }).click();
  const memory = page.getByRole('dialog', { name: 'memory' });
  const status = memory.getByRole('status', { name: 'Status beim Bearbeiten' });
  const skipIntoGerman = memory.getByRole('button', {
    name: 'Kennenlernen überspringen · Englisch → Deutsch',
  });
  const reopenIntoGermanButton = memory.getByRole('button', {
    name: 'Wieder kennenlernen · Englisch → Deutsch',
  });
  await expect(memory.getByRole('button', { name: skipAction })).toHaveCount(2);
  const metBefore = await database(introducedCards(userId));
  await skipIntoGerman.click();
  await expect(reopenIntoGermanButton).toBeFocused();
  await expect(status).toHaveText(
    'Kennenlernen übersprungen · Englisch → Deutsch',
  );
  await expect(memory.getByText(ready)).toHaveCount(1);
  await expect(memory.getByText(unmet)).toHaveCount(1);
  expect(await database(introducedCards(userId))).toBe(metBefore + 1);
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  await reopenIntoGermanButton.click();
  await expect(skipIntoGerman).toBeFocused();
  await expect(status).toHaveText(
    'Kennenlernen wieder offen · Englisch → Deutsch',
  );
  await expect(memory.getByText(unmet)).toHaveCount(2);
  expect(await database(introducedCards(userId))).toBe(metBefore);
  await page.keyboard.press('Escape');

  // A met word that was never practised can be learned again one way round.
  await page.getByRole('button', { exact: true, name: 'the referee' }).click();
  const referee = page.getByRole('dialog', { name: 'the referee' });
  await referee
    .getByRole('button', { name: 'Wieder kennenlernen · Deutsch → Englisch' })
    .click();
  await expect(
    referee.getByRole('button', {
      name: 'Kennenlernen überspringen · Deutsch → Englisch',
    }),
  ).toBeFocused();
  await expect(
    referee.getByRole('button', {
      name: 'Wieder kennenlernen · Englisch → Deutsch',
    }),
  ).toBeVisible();
  await expect(referee.getByText(ready)).toHaveCount(1);
  await expect(referee.getByText(unmet)).toHaveCount(1);
  await page.keyboard.press('Escape');

  // Synonyms and opposites have no learning pass of their own; they follow
  // the word into practice.
  await page.getByRole('button', { exact: true, name: 'happy' }).click();
  const happy = page.getByRole('dialog', { name: 'happy' });
  await expect(happy.getByRole('button', { name: skipAction })).toHaveCount(2);
  await expect(happy.getByText(waiting)).toHaveCount(2);
  await happy
    .getByRole('button', {
      name: 'Kennenlernen überspringen · Englisch → Deutsch',
    })
    .click();
  const reopenHappy = happy.getByRole('button', {
    name: 'Wieder kennenlernen · Englisch → Deutsch',
  });
  await expect(reopenHappy).toBeFocused();
  await expect(happy.getByText(waiting)).toHaveCount(0);
  await expect(happy.getByText(ready)).toHaveCount(3);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await reopenHappy.click();
  await expect(happy.getByText(waiting)).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(happy).toBeHidden();

  // The selection's dialog offers only the translations' learning passes.
  await page.getByLabel('memory auswählen').check();
  await page.getByLabel('happy auswählen').check();
  const dialog = await openSkipDialog(page);
  await expect(dialog).toContainText(
    'nächste Übung, ihre Synonyme und Gegenteile mit ihnen.',
  );
  await expect(dialog.getByRole('region')).toHaveCount(2);
  await expect(dialog.getByRole('region', { name: 'Synonyme' })).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
});

// Pressing Escape is no user activation, so the browser closes the dialog on
// a second Escape while a skip is being saved (see Modal). The skip still
// finishes, and the next opening must not offer to undo it. The selection
// holds one word, open both ways round.
const skipWhileTheDialogCloses = async (
  page: Page,
  saved: () => Promise<boolean>,
) => {
  const dialog = page.getByRole('dialog', {
    name: 'Kennenlernen überspringen',
  });
  const toTarget = dialog.getByRole('region', { name: 'Deutsch → Englisch' });
  const toNative = dialog.getByRole('region', { name: 'Englisch → Deutsch' });
  const saves = await holdServerCalls(page, (body) =>
    body.includes('"cardIds"'),
  );
  await openSkipDialog(page);
  const skipHoliday = toNative.getByRole('button', {
    name: '1 Vokabel überspringen · Englisch → Deutsch',
  });
  await skipHoliday.click();
  const saving = toNative.getByRole('button', {
    name: 'Wird gespeichert … · Englisch → Deutsch',
  });
  await expect(saving).toBeDisabled();
  // Until the browser moves focus off the disabled button, a key pressed
  // there goes nowhere.
  await expect(saving).not.toBeFocused();
  // The browser hides the dialog at once and tells the page a frame later.
  // The skip has to finish after the page has heard of the close.
  const listener = await dialog.evaluateHandle((element) => ({
    closed: new Promise<void>((resolve) => {
      element.addEventListener('close', () => resolve(), { once: true });
    }),
  }));
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await listener.evaluate(({ closed }) => closed);
  expect(saves.held()).toBe(1);
  await saves.release();
  await expect.poll(saved).toBe(true);
  // The skip settles once the page has reloaded its data. Until then the
  // closed dialog keeps its content and stays open for its owner, so an
  // opening in between would go nowhere.
  await expect(
    page.locator('dialog', { hasText: 'Kennenlernen überspringen' }),
  ).toHaveCount(0);

  await openSkipDialog(page);
  await expect(toNative).toContainText('Schon kennengelernt');
  await expect(dialog.getByRole('button', { name: undoAction })).toHaveCount(0);
  await expect(
    toTarget.getByRole('button', {
      name: '1 Vokabel überspringen · Deutsch → Englisch',
    }),
  ).toBeVisible();
};

// Practice asks only what has been learned or skipped, so once a selection's
// open direction is skipped, it offers practice and no longer learning.
test('a selection skips its learning pass per direction and can undo it', async ({
  page,
  signUp,
  database,
}) => {
  const { userId } = await signUp({
    courses: [
      englishCourse({
        [unitName]: [
          word('memory', 'die Erinnerung', 'met'),
          word('the referee', 'der Schiedsrichter', 'met'),
          word('holiday', 'die Ferien', 'unmet'),
        ],
      }),
    ],
  });
  const ids = await database(entryIds(userId));
  await database(reopenIntoGerman(ids.get('memory') ?? ''));
  await openVocabularyList(page);
  const menuButton = page.getByRole('button', { name: 'Weitere Aktionen' });
  const skipItem = page.getByRole('menuitem', {
    exact: true,
    name: 'Kennenlernen überspringen',
  });

  await page.getByLabel('memory auswählen').check();
  await page.getByLabel('the referee auswählen').check();
  await expect(page.getByRole('link', { name: studyActionPattern })).toHaveText(
    ['Kennenlernen', 'Üben'],
  );
  const dialog = await openSkipDialog(page);
  const toTarget = dialog.getByRole('region', { name: 'Deutsch → Englisch' });
  const toNative = dialog.getByRole('region', { name: 'Englisch → Deutsch' });
  const status = dialog.getByRole('status', {
    name: 'Status beim Überspringen',
  });
  await expect(toTarget).toContainText('Alle schon kennengelernt');
  await expect(toTarget.getByRole('button')).toHaveCount(0);
  await expect(toNative).toContainText(
    '1 von 2 Vokabeln noch nicht kennengelernt',
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  const skipButton = toNative.getByRole('button', {
    name: '1 Vokabel überspringen · Englisch → Deutsch',
  });
  const undo = toNative.getByRole('button', {
    name: 'Rückgängig · Englisch → Deutsch',
  });
  await skipButton.click();
  await expect(undo).toBeFocused();
  await expect(toNative).toContainText(
    '1 Vokabel übersprungen · bereit für die erste Übung',
  );
  await expect(status).toHaveText(
    '1 Vokabel übersprungen · Englisch → Deutsch',
  );
  await undo.click();
  // The skip button should take the focus back here (#357).
  await expect(skipButton).toBeVisible();
  await expect(status).toHaveText(
    'Überspringen rückgängig gemacht · Englisch → Deutsch',
  );
  await skipButton.click();
  await expect(undo).toBeFocused();
  await dialog.getByRole('button', { name: 'Fertig' }).click();
  await expect(dialog).toBeHidden();
  await expect(menuButton).toBeFocused();
  expect(await database(introducedCards(userId))).toBe(4);

  // Nothing of the selection is left to skip or learn. The page shows so
  // once it has reloaded; a menu opened before that would be drawn anew and
  // lose the keyboard.
  await expect(
    page.getByRole('link', { exact: true, name: 'Auswahl kennenlernen' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('link', { exact: true, name: 'Auswahl üben' }),
  ).toBeVisible();
  await menuButton.click();
  // The menu takes focus once it is open; an Escape before that would leave
  // the page instead of closing the menu.
  await expect(page.getByRole('menuitem').first()).toBeFocused();
  await expect(skipItem).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(menuButton).toBeFocused();
  await page.getByRole('button', { exact: true, name: 'memory' }).click();
  await expect(
    page.getByRole('dialog', { name: 'memory' }).getByRole('button', {
      name: 'Wieder kennenlernen · Englisch → Deutsch',
    }),
  ).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByLabel('memory auswählen').uncheck();
  await page.getByLabel('the referee auswählen').uncheck();
  await page.getByLabel('holiday auswählen').check();
  const metBefore = await database(introducedCards(userId));
  await skipWhileTheDialogCloses(
    page,
    async () => (await database(introducedCards(userId))) === metBefore + 1,
  );
});

test('a term has one learning pass to skip, without naming a direction', async ({
  page,
  signUp,
}) => {
  await signUp({
    courses: [
      {
        kind: 'terms',
        name: 'Biologie',
        terms: [
          {
            term: 'Enzym',
            definition: 'Ein Eiweiß, das eine Reaktion beschleunigt.',
            keyPoints: [],
            progress: 'unmet',
          },
          {
            term: 'Katalysator',
            definition: 'Ein Stoff, der eine Reaktion beschleunigt.',
            keyPoints: [],
            progress: 'known',
          },
        ],
      },
    ],
  });
  await page.getByRole('link', { exact: true, name: 'Biologie' }).click();

  // With nothing learned yet, the selection offers only learning.
  await page.getByLabel('Enzym auswählen').check();
  await expect(
    page.getByRole('link', { exact: true, name: 'Auswahl kennenlernen' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { exact: true, name: 'Auswahl üben' }),
  ).toHaveCount(0);

  await page.getByLabel('Katalysator auswählen').check();
  const dialog = await openSkipDialog(page);
  await expect(dialog).toContainText(
    '1 von 2 Begriffen noch nicht kennengelernt',
  );
  await expect(dialog).toContainText('in den Details des Begriffs');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await dialog
    .getByRole('button', { exact: true, name: '1 Begriff überspringen' })
    .click();
  await expect(
    dialog.getByRole('button', { exact: true, name: 'Rückgängig' }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { exact: true, name: 'Enzym' }).click();
  const enzym = page.getByRole('dialog', { name: 'Enzym' });
  await enzym
    .getByRole('button', { exact: true, name: 'Wieder kennenlernen' })
    .click();
  await expect(
    enzym.getByRole('status', { name: 'Status beim Bearbeiten' }),
  ).toHaveText('Kennenlernen wieder offen');
  await expect(
    enzym.getByRole('button', {
      exact: true,
      name: 'Kennenlernen überspringen',
    }),
  ).toBeFocused();
});
