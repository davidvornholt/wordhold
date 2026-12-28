import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { failOnPageErrors } from '@davidvornholt/browser-testing/page-errors';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import { word } from '../src/features/sample-data/content/sample-models';
import { expectControlEdgesAtThreeToOne } from './contrast';
import {
  entryRow,
  learnedOneWayOnly,
  openEntry,
  openVocabulary,
  routeServerFunction,
  select,
  serverFunctionAnswer,
} from './course-library';
import { modelAnswers } from './fake-providers/script';
import { type DatabaseRunner, test } from './journey';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const studyPathPattern = /\/study\?/u;
const sentencesPathPattern = /\/sentences\?/u;
const difficultWords = /^(?:adolescent|the souvenir)$/u;
const souvenirExample = 'I bought a souvenir in Lisbon.';
const adolescentNote = 'Das c hört man nicht, wie in adolescence.';
const rhythmNote = 'Nach dem r steht ein stummes h.';
const questionnaireNote = 'Questionnaire schreibt sich mit Doppel-n.';
const linesmanExample = 'The linesman raised his flag at once.';
const spelling = 'Green Line 3 · Unit 4 – Spelling';
const forms = 'Green Line 3 · Unit 5 – Forms';

const show = (page: Page) => page.getByLabel('Anzeigen');
const place = (page: Page) => page.getByLabel('Buch oder Einheit');

// Another device corrects the word's spelling.
const respell = (userId: string, from: string, to: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    yield* sql`
      update entries e set target_text = ${to}
      from courses c
      where c.id = e.course_id and c.owner_id = ${userId}
        and e.target_text = ${from}
    `;
  });

// Each word's details tell its directions apart, with what went wrong in
// each, and a word with synonyms and antonyms has those directions too.
const theDetailsSplitTheDirections = async (page: Page) => {
  await expect(
    page.getByText('1 von 2 Richtungen geübt').first(),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  const souvenir = await openEntry(page, 'the souvenir');
  await expect(souvenir.getByText('das Andenken')).toBeVisible();
  await expect(
    souvenir.getByText('Deutsch → Englisch', { exact: true }),
  ).toBeVisible();
  await expect(
    souvenir.getByText('Englisch → Deutsch', { exact: true }),
  ).toBeVisible();
  await expect(souvenir.getByText('2× nicht gewusst')).toBeVisible();
  await expect(souvenir.getByText('Noch nicht kennengelernt')).toBeVisible();
  await expect(souvenir.getByText(souvenirExample)).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(souvenir).toBeHidden();
  await expect(entryRow(page, 'the souvenir')).toBeFocused();

  const pupil = await openEntry(page, 'the pupil');
  await expect(pupil.getByText('the student')).toBeVisible();
  await expect(pupil.getByText('the teacher')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.keyboard.press('Escape');
};

// Words from different units are practised as one selection, and those
// already met in their example sentences.
const aSelectionCrossesUnits = async (page: Page) => {
  await select(page, 'the souvenir');
  await select(page, 'the pupil');
  await expect(page.getByText('2 Vokabeln ausgewählt')).toBeVisible();
  await page.getByRole('button', { name: 'Auswahl üben' }).click();
  await expect(page).toHaveURL(studyPathPattern);
  await page.goBack();
  await select(page, 'the souvenir');
  const sentences = page.getByRole('button', { name: 'Sätze übersetzen' });
  await expect(sentences).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await sentences.click();
  await expect(page).toHaveURL(sentencesPathPattern);
  await page.goBack();
  await expect(
    page.getByRole('heading', { name: 'Vokabelliste' }),
  ).toBeVisible();
};

// One more answer on the card a word was missed on, rated as nearly right.
const answeredNearlyRight = (userId: string, target: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    yield* sql`insert into reviews (card_id, rating, answer_text, reviewed_at)
      select r.card_id, 2, e.target_text, r.reviewed_at + interval '1 minute'
      from reviews r
      join cards c on c.id = r.card_id
      join entries e on e.id = c.entry_id
      join courses co on co.id = e.course_id
      where co.owner_id = ${userId} and e.target_text = ${target}
        and r.rating = 1
      limit 1`;
  });

// The difficult words come most often missed first, and are selected as
// one set.
const difficultWordsComeFirst = async (page: Page) => {
  await page.reload();
  await show(page).selectOption('Schwierig');
  const words = page.getByRole('button', { name: difficultWords });
  await expect(words).toHaveCount(2);
  await expect(words.nth(0)).toHaveAccessibleName('the souvenir');
  await expect(words.nth(1)).toHaveAccessibleName('adolescent');
  await expect(page.getByText('· 2× nicht gewusst')).toBeVisible();
  await expect(
    page.getByText('· 1× nicht gewusst · 1× fast richtig'),
  ).toBeVisible();
  await expect(entryRow(page, 'the passport')).toBeHidden();
  await page
    .getByRole('button', { name: 'Schwierige Vokabeln auswählen' })
    .click();
  await expect(page.getByText('2 Vokabeln ausgewählt')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

// Words with spelling pitfalls are listed with them; for a word that had
// none, the model finds them while the list is open.
const pitfallsAreListedAndFound = async (page: Page) => {
  await page.reload();
  await modelAnswers('the rhythm', {
    words: [
      {
        pitfalls: [
          {
            word: 'rhythm',
            letters: ['h'],
            misspelling: 'rythm',
            note: rhythmNote,
          },
        ],
      },
    ],
  });
  await place(page).selectOption({ label: spelling });
  await show(page).selectOption('Mit Stolperstellen');
  await expect(page.getByText(adolescentNote)).toBeVisible();
  await expect(page.getByText(rhythmNote)).toBeVisible();
  await expect(page.getByText('Stolperstellen werden gesucht')).toBeHidden();
  await expect(entryRow(page, 'the souvenir')).toBeHidden();
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  const adolescent = await openEntry(page, 'adolescent');
  await expect(adolescent.getByText(adolescentNote)).toBeVisible();
  await page.keyboard.press('Escape');
  await page
    .getByRole('button', { name: 'Vokabeln mit Stolperstellen auswählen' })
    .click();
  await expect(page.getByText('2 Vokabeln ausgewählt')).toBeVisible();
  await show(page).selectOption('Alle');
  await expect(page.getByText('Stolperstelle', { exact: true })).toBeHidden();
};

// Pitfalls the server found for a spelling another device changed while
// the list's request was on its way belong to the new spelling, not to the
// word the list still shows.
const pitfallsKeepToTheirSpelling = async (
  page: Page,
  database: DatabaseRunner,
  userId: string,
) => {
  await page.reload();
  await modelAnswers('the questionnaire', {
    words: [
      {
        pitfalls: [
          {
            word: 'questionnaire',
            letters: ['n'],
            misspelling: 'questionaire',
            note: questionnaireNote,
          },
        ],
      },
    ],
  });
  await routeServerFunction(page, 'prepareSpellingPitfalls', async (route) => {
    await database(respell(userId, 'the questionaire', 'the questionnaire'));
    await route.continue();
  });
  await place(page).selectOption({ label: forms });
  const searched = serverFunctionAnswer(page, 'prepareSpellingPitfalls');
  await show(page).selectOption('Mit Stolperstellen');
  await searched;
  await expect(page.getByText('Stolperstellen werden gesucht')).toBeHidden();
  await expect(
    page.getByText('Für diese Auswahl wurden keine Vokabeln gefunden.'),
  ).toBeVisible();
  await expect(page.getByText(questionnaireNote)).toBeHidden();
  await page.unrouteAll();
  await page.reload();
  await place(page).selectOption({ label: forms });
  await show(page).selectOption('Mit Stolperstellen');
  await expect(entryRow(page, 'the questionnaire')).toBeVisible();
  await expect(page.getByText(questionnaireNote)).toBeVisible();
  await show(page).selectOption('Alle');
  await place(page).selectOption('Alle');
};

// A word without an example gets one from the model, marked as made by AI.
const anExampleIsGenerated = async (page: Page) => {
  await modelAnswers('the linesman', {
    sentences: [
      {
        target: linesmanExample,
        native: 'Der Linienrichter hob sofort seine Fahne.',
      },
    ],
  });
  const linesman = await openEntry(page, 'the linesman');
  await linesman.getByRole('button', { name: 'Beispielsatz erzeugen' }).click();
  await expect(
    linesman.getByRole('status').filter({ hasText: linesmanExample }),
  ).toBeFocused();
  await expect(
    linesman.getByText('Der Linienrichter hob sofort seine Fahne.'),
  ).toBeVisible();
  await expect(linesman.getByText('Mit KI erzeugt')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.keyboard.press('Escape');
};

test('the vocabulary list shows each word by direction, finds the difficult ones and their pitfalls', async ({
  page,
  signUp,
  database,
}) => {
  const { userId } = await signUp({
    courses: [
      {
        kind: 'language',
        name: 'Englisch',
        targetLanguage: 'en',
        practisesRelatedWords: true,
        books: [
          {
            name: 'Green Line 2',
            units: [
              {
                name: 'Unit 2 – School',
                words: [
                  word('the pupil', 'der Schüler', 'known', {
                    related: {
                      synonyms: ['the student'],
                      antonyms: ['the teacher'],
                    },
                  }),
                ],
              },
            ],
            words: [],
          },
          {
            name: 'Green Line 3',
            units: [
              {
                name: 'Unit 3 – Holidays',
                words: [
                  word('the souvenir', 'das Andenken', 'fragile', {
                    example: {
                      target: souvenirExample,
                      native: 'Ich habe in Lissabon ein Andenken gekauft.',
                    },
                  }),
                  word('the linesman', 'der Linienrichter', 'known'),
                  word('the passport', 'der Reisepass', 'known'),
                ],
              },
              {
                name: 'Unit 4 – Spelling',
                words: [
                  word('adolescent', 'jugendlich', 'relearning', {
                    pitfall: { tricky: 'sc', note: adolescentNote },
                  }),
                  word('the rhythm', 'der Rhythmus', 'known'),
                ],
              },
              {
                name: 'Unit 5 – Forms',
                words: [word('the questionaire', 'der Fragebogen', 'known')],
              },
            ],
            words: [],
          },
        ],
      },
    ],
  });
  await database(learnedOneWayOnly(userId, ['the souvenir', 'adolescent']));
  await database(answeredNearlyRight(userId, 'adolescent'));
  await openVocabulary(page);

  await theDetailsSplitTheDirections(page);
  await aSelectionCrossesUnits(page);
  await difficultWordsComeFirst(page);
  await pitfallsAreListedAndFound(page);
  await pitfallsKeepToTheirSpelling(page, database, userId);
  await anExampleIsGenerated(page);
  await expect(failOnPageErrors(page)).resolves.toBeUndefined();
});
