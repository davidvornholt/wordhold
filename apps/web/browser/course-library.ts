import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page and Route through playwright/test, a chain Biome does not follow.
import { expect, type Page, type Route } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import {
  type SampleBook,
  type SampleCourse,
  type SampleUnit,
  word,
} from '../src/features/sample-data/content/sample-models';

// Helpers for the journeys through a course's pages, its books, units and
// words. Words are found by their target text among the member's courses,
// so a journey names them as the learner sees them.

// A textbook the learner has finished, one they are working through and a
// novel, whose words live in the book itself.
export const earlierBook: SampleBook = {
  name: 'Green Line 2',
  units: [
    {
      name: 'Unit 2 – School',
      words: [
        word('the pupil', 'der Schüler', 'known'),
        word('the classroom', 'das Klassenzimmer', 'known'),
      ],
    },
  ],
  words: [],
};
export const holidays: SampleUnit = {
  name: 'Unit 3 – Holidays',
  words: [
    word('memory', 'die Erinnerung', 'known'),
    word('the beach', 'der Strand', 'known'),
    word('the suitcase', 'der Koffer', 'known'),
    word('the holiday', 'die Ferien', 'known'),
  ],
};
export const sport: SampleUnit = {
  name: 'Unit 4 – Sport',
  words: [
    word('the goal', 'das Tor', 'unmet'),
    word('to win', 'gewinnen', 'unmet'),
    word('the coach', 'der Trainer', 'unmet'),
  ],
};
export const emptyUnit: SampleUnit = { name: 'Unit 5 – Empty', words: [] };
export const novel: SampleBook = {
  name: 'The Hobbit',
  units: [],
  words: [
    word('the burglar', 'der Einbrecher', 'known'),
    word('the dragon', 'der Drache', 'known'),
  ],
};

// Words to correct, move and delete, with units that end up empty.
export const wordListCourse: SampleCourse = {
  kind: 'language',
  name: 'Englisch',
  targetLanguage: 'en',
  practisesRelatedWords: false,
  books: [
    {
      name: 'Green Line 2',
      units: [
        {
          name: 'Unit 2 – School',
          words: [word('the pupil', 'der Schüler', 'known')],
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
            word('memory', 'die Erinnerung', 'known', {
              example: {
                target: 'That trip to Wanaka is a happy memory.',
                native: 'Diese Reise nach Wanaka ist eine schöne Erinnerung.',
              },
            }),
            word('the referee', 'der Schiedsrichter', 'known'),
            word('the passport', 'der Reisepass', 'known'),
          ],
        },
        {
          name: 'Unit 4 – Sport',
          words: [word('the trophy', 'der Pokal', 'known')],
        },
        {
          name: 'Unit 6 – Travel',
          words: [word('the ferry', 'die Fähre', 'known')],
        },
        {
          name: 'Unit 7 – Hostels',
          words: [word('the hostel', 'die Herberge', 'known')],
        },
        { name: 'Unit 8 – Gone soon', words: [] },
      ],
      words: [],
    },
  ],
};

const textArray = (texts: ReadonlyArray<string>) => JSON.stringify(texts);

const ownedEntries = (userId: string, words: ReadonlyArray<string>) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    return yield* sql<{ readonly id: string }>`
      select e.id from entries e join courses c on c.id = e.course_id
      where c.owner_id = ${userId}
        and e.target_text = any(array(select jsonb_array_elements_text(
          ${textArray(words)}::jsonb)))
    `;
  });

const idArray = (rows: ReadonlyArray<{ readonly id: string }>) =>
  `{${rows.map((row) => row.id).join(',')}}`;

// The words were learned from German to the target language only: their
// cards the other way round are new again, as if never met, with their
// answers gone.
export const learnedOneWayOnly = (
  userId: string,
  words: ReadonlyArray<string>,
) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const entries = yield* ownedEntries(userId, words);
    const cards = yield* sql<{ readonly id: string }>`
      update cards set introduced_at = null, state = 'new', due_at = null,
        stability = null, stability_fast = null, difficulty = null, reps = 0,
        lapses = 0, scheduled_days = 0, learning_steps = 0,
        last_reviewed_at = null
      where direction = 'to_native'
        and entry_id = any(${idArray(entries)}::uuid[])
      returning id
    `;
    yield* sql`delete from reviews where card_id = any(${idArray(cards)}::uuid[])`;
  });

// The word's card from German to the target language came due an hour ago.
export const dueOneWay = (userId: string, target: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const entries = yield* ownedEntries(userId, [target]);
    yield* sql`
      update cards set due_at = now() - interval '1 hour'
      where direction = 'to_target'
        and entry_id = any(${idArray(entries)}::uuid[])
    `;
  });

// The unit is deleted, as from another device.
export const removeUnit = (userId: string, name: string) =>
  Effect.flatMap(
    Database,
    (sql) => sql`delete from units u using books b, courses c
      where u.book_id = b.id and b.course_id = c.id
        and c.owner_id = ${userId} and u.name = ${name}`,
  );

// The server function's ID in the production build, which names its
// endpoint. The build lists every server function by name in one module.
const serverFunctionIds = (() => {
  const directory = join(import.meta.dirname, '../.output/server');
  const resolver = readdirSync(directory).find((name) =>
    name.includes('server-fn-resolver'),
  );
  if (resolver === undefined) {
    throw new Error('The production build lists no server functions.');
  }
  const source = readFileSync(join(directory, resolver), 'utf8');
  return new Map(
    [
      ...source.matchAll(
        /"(?<id>[0-9a-f]{64})": \{\s*functionName: "(?<name>\w+)_createServerFn_handler"/gu,
      ),
    ].map((match) => [match.groups?.name ?? '', match.groups?.id ?? '']),
  );
})();

const serverFunctionPath = (name: string) => {
  const id = serverFunctionIds.get(name);
  if (id === undefined) {
    throw new Error(`The build has no server function named ${name}.`);
  }
  return `/_serverFn/${id}`;
};

// Lets a test answer one of the app's server functions itself, to force a
// state the real server rarely produces, such as a failed or slow save.
export const routeServerFunction = async (
  page: Page,
  name: string,
  handler: (route: Route) => Promise<void>,
) => {
  await page.route(`**${serverFunctionPath(name)}*`, handler);
};

// Holds the calls to one of the app's server functions until `release`, as a
// slow connection would, such as a page's reload after a save. Calls after
// the release go through, and `calls` counts them all.
export const holdServerFunction = async (page: Page, name: string) => {
  const held: Array<Route> = [];
  let holding = true;
  let calls = 0;
  await routeServerFunction(page, name, async (route) => {
    calls += 1;
    if (holding) {
      held.push(route);
      return;
    }
    await route.fallback();
  });
  return {
    held: () => held.length,
    calls: () => calls,
    release: async () => {
      holding = false;
      for (const route of held.splice(0)) {
        await route.continue();
      }
    },
  };
};

// The next answer of one of the app's server functions.
export const serverFunctionAnswer = (page: Page, name: string) => {
  const path = serverFunctionPath(name);
  return page.waitForResponse((response) =>
    new URL(response.url()).pathname.startsWith(path),
  );
};

// Opens a course from the overview.
export const openCourse = async (page: Page, name: string) => {
  await page.getByRole('link', { exact: true, name }).first().click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
};

// Follows a link on the page and waits for the page it leads to.
export const follow = async (page: Page, name: string, heading = name) => {
  await page.getByRole('link', { exact: true, name }).first().click();
  await expect(
    page.getByRole('heading', { level: 1, name: heading }),
  ).toBeVisible();
};

// Exact names: the direction progress bars are also labelled with "Englisch".
export const targetField = (page: Page) =>
  page.getByRole('textbox', { exact: true, name: 'Englisch' });
export const nativeField = (page: Page) =>
  page.getByRole('textbox', { exact: true, name: 'Deutsch' });

// Types a word into the open entry form and files it with Enter.
export const typeWord = async (page: Page, target: string, native: string) => {
  await targetField(page).fill(target);
  await nativeField(page).fill(native);
  await nativeField(page).press('Enter');
  await expect(
    page.getByRole('status', { name: 'Status beim Eintragen einer Vokabel' }),
  ).toHaveText(`„${target}“ eingetragen.`);
};

export const openVocabulary = async (page: Page) => {
  await openCourse(page, 'Englisch');
  await follow(page, 'Vokabelliste');
};
export const intro = (page: Page) =>
  page.getByText('Hake an, was du gezielt üben möchtest.', { exact: false });

// The words of a list, selected and changed together or opened one by one.
export const selectionNotice = (page: Page) =>
  page.getByRole('status', { name: 'Status der Auswahl' });
export const entryRow = (page: Page, name: string) =>
  page.getByRole('button', { exact: true, name });
export const select = (page: Page, name: string) =>
  page.getByLabel(`${name} auswählen`).check();
export const menuButton = (page: Page) =>
  page.getByRole('button', { name: 'Weitere Aktionen' });
export const moveItem = (page: Page) =>
  page.getByRole('menuitem', { name: 'Auswahl verschieben' });
export const deleteItem = (page: Page) =>
  page.getByRole('menuitem', { name: 'Auswahl löschen' });
export const chooseMove = async (page: Page) => {
  await menuButton(page).click();
  await moveItem(page).click();
};
export const chooseDelete = async (page: Page) => {
  await menuButton(page).click();
  await deleteItem(page).click();
};
export const openEntry = async (page: Page, name: string) => {
  await entryRow(page, name).click();
  return page.getByRole('dialog', { name });
};
