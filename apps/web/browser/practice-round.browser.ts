import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import { word } from '../src/features/sample-data/content/sample-models';
import { normalizeAnswer } from '../src/shared/grading/normalize';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { modelAnswers, modelFails } from './fake-providers/script';
import { test } from './journey';
import {
  askedWord,
  barShares,
  dueDates,
  entryOf,
  misspelled,
  paint,
  stretchWidths,
} from './practice-sittings';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// Overruling a typo does not store it as another answer.
const overruleConsequence = /nicht als weitere Lösung/u;
// Not every screen reader reads a placeholder, so the word to write out,
// which stands in the field until typing starts, is also its description.
const retypeTemplate = /Vorlage: history/u;
const toEnglish = /Deutsch → Englisch/u;
const toGerman = /Englisch → Deutsch/u;
const mixed = /Gemischt/u;
const phrase = 'to take something into consideration';

const writeOut = (page: Page) => page.getByLabel('Schreib die Antwort ab');
const check = (page: Page) => page.getByRole('button', { name: 'Prüfen' });
const next = (page: Page) =>
  page.getByRole('button', { exact: true, name: 'Weiter' });

// A missed word is written out on its line before the card moves on, and a
// copy that is not exact is refused.
const missTheHistory = async (page: Page) => {
  const answer = page.getByLabel('Deine Antwort');
  await answer.fill('histroy');
  await check(page).click();
  await expect(page.getByText('Noch nicht sicher')).toBeVisible();
  const retype = writeOut(page);
  await expect(retype).toBeFocused();
  await expect(retype).toHaveAccessibleDescription(retypeTemplate);
  await expect(next(page)).toBeDisabled();
  await retype.fill('historie');
  await next(page).click();
  await expect(
    page.getByText('Noch nicht ganz. Schreib die Vokabel genau so ab.'),
  ).toBeVisible();
  await expect(retype).toHaveValue('');
  await expect(retype).toBeFocused();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await retype.fill('history');
  await retype.press('Enter');
};

// A typo the judge rejected is counted as right on the learner's word, but
// not stored as another answer.
const overruleTheHoliday = async (page: Page) => {
  await page.getByLabel('Deine Antwort').fill('holidya');
  await check(page).click();
  await expect(page.getByText('Noch nicht sicher')).toBeVisible();
  const overrule = page.getByRole('button', { name: 'Als richtig werten' });
  await expect(overrule).toHaveAccessibleDescription(overruleConsequence);
  await overrule.click();
};

// An unknown phrase reveals its solution, which stands whole in the field
// it is copied into at every phone width.
const giveUpOnThePhrase = async (page: Page) => {
  await page.getByRole('button', { name: 'Weiß ich nicht' }).click();
  await expect(page.getByText('Nicht gewusst')).toBeVisible();
  await expect(page.getByText(`Erwartet: ${phrase}`)).toBeVisible();
  const retype = writeOut(page);
  await expect(retype).toBeFocused();
  await expect(retype).toHaveAttribute('placeholder', phrase);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  const size = page.viewportSize();
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 800 });
    // The placeholder phrase, written into the field for a moment, has to
    // fit without scrolling once the field has measured its new width.
    const overflow = () =>
      retype.evaluate((field: HTMLTextAreaElement) => {
        field.value = field.placeholder;
        const hidden = {
          across: field.scrollWidth - field.clientWidth,
          down: field.scrollHeight - field.clientHeight,
        };
        field.value = '';
        return hidden;
      });
    await expect
      .poll(overflow, { message: `${width} px wide` })
      .toEqual({ across: 0, down: 0 });
  }
  if (size !== null) {
    await page.setViewportSize(size);
  }
  // The wrapping line still takes no line breaks: Enter sends the copy with
  // or without Shift, as in a one-line field.
  await retype.fill(phrase);
  await retype.press('Shift+Enter');
};

// An answer the course learned earlier is right, and the book's word still
// stands beside it.
const answerTheJourneyAsLearned = async (page: Page) => {
  await page.getByLabel('Deine Antwort').fill('the trip');
  await check(page).click();
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('status').filter({ hasText: 'Im Buch' }),
  ).toContainText('Im Buch: the journey');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await next(page).click();
};

// The judge cannot be reached: the answer stays ungraded.
const leaveTheHarbourUngraded = async (page: Page) => {
  await page.getByLabel('Deine Antwort').fill('harbr');
  await check(page).click();
  await expect(
    page.getByText('Der KI-Prüfer ist gerade nicht erreichbar'),
  ).toBeVisible();
  await next(page).click();
};

// What happens to each card, by the word it asks for.
const firstPass = new Map([
  ['Geschichte', missTheHistory],
  ['Ferien', overruleTheHoliday],
  ['etwas berücksichtigen', giveUpOnThePhrase],
  ['die Reise', answerTheJourneyAsLearned],
  ['der Hafen', leaveTheHarbourUngraded],
]);

const secondTry = new Map([
  ['Geschichte', 'history'],
  ['etwas berücksichtigen', phrase],
]);

const dueWords = [
  word('history', 'Geschichte', 'due'),
  word('holiday', 'Ferien', 'due'),
  word(phrase, 'etwas berücksichtigen', 'due'),
  word('the journey', 'die Reise', 'due'),
  word('the harbour', 'der Hafen', 'due'),
];

// The summary of the round: two cards right at once, two after a mistake,
// and one the judge could not grade.
const expectSummaryOfTheRound = async (page: Page) => {
  await expect(
    page.getByRole('heading', { level: 2, name: 'Für jetzt geschafft' }),
  ).toBeFocused();
  await expect(
    page.getByText('Erster Durchgang: 5 von 5 Karten'),
  ).toBeAttached();
  const count = (label: string) =>
    page
      .getByRole('term')
      .filter({ hasText: label })
      .locator('xpath=following-sibling::dd');
  await expect(count('Auf Anhieb richtig')).toHaveText('2');
  await expect(count('Nach Fehlern richtig')).toHaveText('2');
  await expect(page.getByText('Weiterhin unsicher')).toHaveCount(0);
  await expect(
    page.getByText(
      '1 Karte konnte nicht bewertet werden. Lernstand und Termin blieben unverändert.',
    ),
  ).toBeVisible();
  // The bar draws the same counts, and the ungraded card stays faint.
  expect(await barShares(page)).toEqual({ done: 2, again: 2, open: 1 });
  const widths = await stretchWidths(page);
  expect(widths[0]).toBeGreaterThan(0);
  expect(widths[1]).toBeCloseTo(widths[0] ?? 0, 0);
  expect(widths[2]).toBeCloseTo((widths[0] ?? 0) / 2, 0);
  // Each count the bar draws carries a piece of its stretch before its
  // label, painted as the stretch is: solid, then a pattern of strokes.
  await expect(page.locator('[data-figure-mark]')).toHaveCount(2);
  const [solid, broken] = await paint(page, '[data-stretch]');
  expect(solid).toContain('none');
  expect(broken).toContain('repeating-linear-gradient');
  expect(await paint(page, '[data-figure-mark]')).toEqual([solid, broken]);
};

test('a sitting of due words runs from the overview through the after-round to its summary', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({
    courses: [
      {
        kind: 'language',
        name: 'Englisch',
        targetLanguage: 'en',
        practisesRelatedWords: false,
        books: [
          {
            name: 'Green Line 3',
            units: [
              {
                name: 'Unit 1',
                words: dueWords,
              },
            ],
            words: [],
          },
        ],
      },
    ],
  });
  // An answer a judge accepted in an earlier sitting.
  const journey = await database(entryOf(member.userId, 'the journey'));
  await database(
    Effect.gen(function* () {
      const sql = yield* Database;
      yield* sql`insert into accepted_answers
          (entry_id, direction, text, normalized, source)
        values (${journey.entryId}, 'to_target', 'the trip',
          ${normalizeAnswer('the trip')}, 'judge')`;
    }),
  );
  await modelAnswers('histroy', misspelled('Zwei Buchstaben sind vertauscht.'));
  await modelAnswers('holidya', misspelled('Zwei Buchstaben sind vertauscht.'));
  await modelFails('harbr');

  // The start offers each direction and their mix.
  await page.getByRole('link', { name: '10 Karten üben' }).click();
  await expect(
    page.getByRole('group', { name: 'Welche Richtung?' }),
  ).toBeVisible();
  await expect(page.getByRole('radio', { name: mixed })).toBeEnabled();
  await expect(page.getByRole('radio', { name: toGerman })).toBeEnabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.getByRole('radio', { name: toEnglish }).check();
  await page.getByRole('link', { name: '5 Karten starten' }).click();

  // A running sitting keeps its direction and leads back to the overview.
  const answer = page.getByLabel('Deine Antwort');
  await expect(answer).toBeFocused();
  await expect(page.getByText('0 von 5 Karten bearbeitet')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Richtung ändern' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('link', { exact: true, name: 'Übersicht' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Zurück zur Übersicht' }),
  ).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  for (let card = 1; card <= 5; card += 1) {
    await expect(
      page.getByText(`${card - 1} von 5 Karten bearbeitet`),
    ).toBeVisible();
    await expect(answer).toBeFocused();
    const asked = await askedWord(page);
    const practise = firstPass.get(asked);
    if (practise === undefined) {
      throw new Error(`The sitting asked for ${asked}.`);
    }
    await practise(page);
  }

  // The missed and unknown cards come back once the section is done.
  for (let card = 1; card <= 2; card += 1) {
    await expect(page.getByText('Nachrunde', { exact: true })).toBeVisible();
    await expect(
      page.getByText('Übersetze auf Englisch · Noch einmal'),
    ).toBeVisible();
    await expect(answer).toBeFocused();
    const asked = await askedWord(page);
    await answer.fill(secondTry.get(asked) ?? '');
    await check(page).click();
    await expect(page.getByText('Diesmal richtig')).toBeVisible();
    await next(page).click();
  }

  await expectSummaryOfTheRound(page);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
});

// An answer about the bridge that the judge cannot grade, and the summary
// that says the card was left as it was.
const leaveTheBridgeUngraded = async (page: Page) => {
  const answer = page.getByLabel('Deine Antwort');
  await answer.fill('bridgg');
  await answer.press('Enter');
  await expect(
    page.getByText('Der KI-Prüfer ist gerade nicht erreichbar'),
  ).toBeVisible();
  await next(page).click();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Für jetzt geschafft' }),
  ).toBeFocused();
  await expect(
    page.getByText(
      '1 Karte konnte nicht bewertet werden. Lernstand und Termin blieben unverändert.',
    ),
  ).toBeVisible();
};

test('one-card sittings count in the singular, the start offers only the direction with cards left, and ungraded answers keep the schedule', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({
    courses: [
      {
        kind: 'language',
        name: 'Englisch',
        targetLanguage: 'en',
        practisesRelatedWords: false,
        books: [
          {
            name: 'Green Line 3',
            units: [
              {
                name: 'Unit 2',
                words: [word('the bridge', 'die Brücke', 'due')],
              },
            ],
            words: [],
          },
        ],
      },
    ],
  });
  await modelFails('bridgg');
  const answer = page.getByLabel('Deine Antwort');
  const summary = page.getByRole('heading', {
    level: 2,
    name: 'Für jetzt geschafft',
  });
  const firstPassOfOne = page.getByText('Erster Durchgang: 1 von 1 Karte', {
    exact: true,
  });

  await page.getByRole('link', { name: '2 Karten üben' }).click();
  await page.getByRole('radio', { name: toEnglish }).check();
  await page.getByRole('link', { name: '1 Karte starten' }).click();
  await expect(page.getByText('0 von 1 Karte bearbeitet')).toBeVisible();
  await expect(page.getByText('0 von 1 Karten bearbeitet')).toHaveCount(0);
  await answer.fill('the bridge');
  await answer.press('Enter');
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  await next(page).click();

  await expect(summary).toBeFocused();
  await expect(firstPassOfOne).toBeAttached();
  await expect(
    page.getByText('Erster Durchgang: 1 von 1 Karten', { exact: true }),
  ).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  // Only the other direction has a card left, so there is nothing to mix.
  await page.getByRole('link', { exact: true, name: 'Übersicht' }).click();
  await page.getByRole('link', { name: '1 Karte üben' }).click();
  await expect(page.getByRole('radio', { name: toEnglish })).toBeDisabled();
  await expect(page.getByRole('radio', { name: mixed })).toBeDisabled();
  await expect(page.getByText('Nur eine Richtung hat Karten')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.getByRole('radio', { name: toGerman }).check();
  await page.getByRole('link', { name: '1 Karte starten' }).click();

  // An answer the judge cannot grade leaves the card as it was.
  await leaveTheBridgeUngraded(page);
  await expect(firstPassOfOne).toBeAttached();
  await expect(page.getByRole('button', { name: 'Weiter üben' })).toHaveCount(
    0,
  );
  expect(await barShares(page)).toEqual({ done: 0, again: 0, open: 1 });
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  // So does one about the card not yet due, practised from the word list.
  const plannedDue = await database(dueDates(member.userId, 'to_target'));
  await page.getByRole('link', { name: 'Zurück zur Übersicht' }).click();
  await page.getByRole('link', { name: 'Englisch' }).click();
  await page.getByRole('link', { name: 'Vokabelliste' }).click();
  await page.getByRole('checkbox', { name: 'the bridge auswählen' }).check();
  await page.getByRole('button', { name: 'Auswahl üben' }).click();
  await page.getByRole('radio', { name: toEnglish }).check();
  await page.getByRole('link', { name: '1 Karte starten' }).click();
  await leaveTheBridgeUngraded(page);
  expect(await database(dueDates(member.userId, 'to_target'))).toEqual(
    plannedDue,
  );
});
