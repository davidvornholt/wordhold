// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page, type Route } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import type {
  SampleCourse,
  SampleWord,
} from '../src/features/sample-data/content/sample-models';

// Helpers for the journeys about new vocabulary: typing it into a unit,
// learning it, skipping its learning pass, and studying a selection.

export const courseName = 'Englisch';
export const bookName = 'Green Line 3';
export const unitName = 'Unit 3 – Holidays';

// An English course with one book whose units hold the given words.
export const englishCourse = (
  units: Readonly<Record<string, ReadonlyArray<SampleWord>>>,
  options: { readonly practisesRelatedWords?: boolean } = {},
): SampleCourse => ({
  kind: 'language',
  name: courseName,
  targetLanguage: 'en',
  practisesRelatedWords: options.practisesRelatedWords ?? false,
  books: [
    {
      name: bookName,
      units: Object.entries(units).map(([name, words]) => ({ name, words })),
      words: [],
    },
  ],
});

// From the overview through the course and its book to a unit's page.
export const openUnit = async (page: Page, unit = unitName) => {
  await page.getByRole('link', { exact: true, name: courseName }).click();
  await page.getByRole('link', { exact: true, name: bookName }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: bookName }),
  ).toBeVisible();
  await page.getByRole('link', { exact: true, name: unit }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: unit }),
  ).toBeVisible();
};

// The unit page's link that starts learning one direction.
export const learnDirectionLink = (
  page: Page,
  direction: string,
  label: string,
) =>
  page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: direction }) })
    .getByRole('link', { exact: true, name: label });

// How many of a member's translation cards have been met or skipped.
export const introducedCards = (userId: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const [row] = yield* sql<{ readonly count: number }>`
      select count(*)::int as count from cards c
      join entries e on e.id = c.entry_id
      join courses co on co.id = e.course_id
      where co.owner_id = ${userId} and c.introduced_at is not null
        and c.direction in ('to_target', 'to_native')
    `;
    return row?.count ?? 0;
  });

// The ids of a member's entries, by their foreign word.
export const entryIds = (userId: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const rows = yield* sql<{ readonly id: string; readonly target: string }>`
      select e.id, e.target_text as target from entries e
      join courses co on co.id = e.course_id
      where co.owner_id = ${userId}
    `;
    return new Map(rows.map((row) => [row.target, row.id]));
  });

// A server function call is a POST to /_serverFn/<hash>, and its body names
// the fields it sends, so a call is told apart by what its body contains.
const serverCall = (route: Route, matches: (body: string) => boolean) =>
  route.request().method() === 'POST' &&
  matches(route.request().postData() ?? '');

// Holds the matching server calls until `release`, as a slow connection
// would, to reach the state while a save is under way.
export const holdServerCalls = async (
  page: Page,
  matches: (body: string) => boolean,
) => {
  const held: Array<Route> = [];
  await page.route('**/_serverFn/**', async (route) => {
    if (serverCall(route, matches)) {
      held.push(route);
      return;
    }
    await route.fallback();
  });
  return {
    held: () => held.length,
    release: async () => {
      for (const route of held.splice(0)) {
        await route.continue();
      }
    },
  };
};

// Drops the next `times` matching server calls, as a lost connection would.
export const dropServerCalls = async (
  page: Page,
  matches: (body: string) => boolean,
  times: number,
) => {
  let left = times;
  await page.route('**/_serverFn/**', async (route) => {
    if (left > 0 && serverCall(route, matches)) {
      left -= 1;
      await route.abort('connectionreset');
      return;
    }
    await route.fallback();
  });
  return {
    dropAgain: (count: number) => {
      left = count;
    },
  };
};
