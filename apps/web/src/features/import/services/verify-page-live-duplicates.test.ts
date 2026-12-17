import { describe, expect, it } from 'bun:test';
import { Database } from '@wordhold/db/client';
import {
  testDatabaseLayer,
  withMigratedTestDatabase,
} from '@wordhold/db/testing/postgres-test-database';
import { Effect } from 'effect';
import { seedOwner } from '../../../shared/testing/owner-fixture';
import { DuplicateEntryError } from '../errors/duplicate-entry-error';
import { decodeImportPayload } from '../schemas/import-payload';
import { verifyPageLive } from './verify-page-live';

const ownerId = 'owner';

const courseId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const pageIds = [
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
] as const;

const entry = (targetText: string, extras: Record<string, unknown> = {}) => ({
  unit: { kind: 'new' as const, name: 'Unit 3' },
  targetText,
  nativeText: 'Erinnerung',
  ...extras,
});

const seedCourse = Effect.gen(function* () {
  const sql = yield* Database;
  yield* seedOwner(ownerId);
  yield* sql`
    insert into courses (owner_id, id, name, target_language)
    values (${ownerId}, ${courseId}, 'French', 'fr')
  `;
  yield* sql`
    insert into pages (id, course_id, image_path)
    values
      (${pageIds[0]}, ${courseId}, 'first.png'),
      (${pageIds[1]}, ${courseId}, 'second.png'),
      (${pageIds[2]}, ${courseId}, 'third.png')
  `;
});

const currentBook = { kind: 'new', name: 'Découvertes 3' } as const;

const importEntries = (
  pageId: string,
  entries: ReadonlyArray<Record<string, unknown>>,
  book: Record<string, unknown> = currentBook,
) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    return yield* Effect.result(
      verifyPageLive(
        sql,
        decodeImportPayload({ pageId, book, entries }),
        courseId,
      ),
    );
  });

const entryCount = Effect.gen(function* () {
  const sql = yield* Database;
  const rows = yield* sql<{ readonly count: number }>`
    select count(*)::integer as count from entries
  `;
  return rows[0]?.count;
});

const originalPlusTwoExceptions = 3;

describe('verifyPageLive duplicates', () => {
  it('rejects a re-scan of the same words and leaves the page unclaimed', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) =>
        Effect.gen(function* () {
          yield* seedCourse;
          yield* importEntries(pageIds[0], [entry('mémoire')]);
          const rescan = yield* importEntries(pageIds[1], [
            entry('  mémoire!! '),
            entry('livre'),
          ]);
          expect(rescan._tag).toBe('Failure');
          expect(
            rescan._tag === 'Failure' ? rescan.failure : null,
          ).toBeInstanceOf(DuplicateEntryError);
          const sql = yield* Database;
          const pages = yield* sql<{ readonly status: string }>`
            select status from pages where id = ${pageIds[1]}
          `;
          expect(pages[0]?.status).toBe('awaiting_verification');
          expect(yield* entryCount).toBe(1);
        }).pipe(Effect.provide(testDatabaseLayer(database.url))),
      ),
    );
  });

  it('imports a casing or example variant only as a confirmed exception', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) =>
        Effect.gen(function* () {
          yield* seedCourse;
          yield* importEntries(pageIds[0], [
            entry('mémoire', {
              example: {
                targetText: 'Une bonne mémoire.',
                source: 'textbook',
              },
            }),
          ]);
          const unconfirmed = yield* importEntries(pageIds[1], [
            entry('Mémoire', {
              example: {
                targetText: 'Une bonne mémoire.',
                source: 'textbook',
              },
            }),
          ]);
          expect(unconfirmed._tag).toBe('Failure');
          const casingVariant = yield* importEntries(pageIds[1], [
            entry('Mémoire', {
              example: {
                targetText: 'Une bonne mémoire.',
                source: 'textbook',
              },
              duplicateException: true,
            }),
          ]);
          expect(casingVariant._tag).toBe('Success');
          const exampleVariant = yield* importEntries(pageIds[2], [
            entry('mémoire', {
              example: {
                targetText: 'La mémoire humaine.',
                source: 'textbook',
              },
              duplicateException: true,
            }),
          ]);
          expect(exampleVariant._tag).toBe('Success');
          expect(yield* entryCount).toBe(originalPlusTwoExceptions);
        }).pipe(Effect.provide(testDatabaseLayer(database.url))),
      ),
    );
  });
});

describe('verifyPageLive course-wide duplicates', () => {
  it('rejects a word already stored in another book of the course', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) =>
        Effect.gen(function* () {
          yield* seedCourse;
          yield* importEntries(pageIds[0], [entry('mémoire')], {
            kind: 'new',
            name: 'Découvertes 2',
          });
          const repeated = yield* importEntries(pageIds[1], [entry('mémoire')]);
          expect(
            repeated._tag === 'Failure' ? repeated.failure : null,
          ).toBeInstanceOf(DuplicateEntryError);
          expect(yield* entryCount).toBe(1);
        }).pipe(Effect.provide(testDatabaseLayer(database.url))),
      ),
    );
  });

  it('refuses to confirm an exact duplicate even with consent', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) =>
        Effect.gen(function* () {
          yield* seedCourse;
          yield* importEntries(pageIds[0], [entry('mémoire')]);
          const rescan = yield* importEntries(pageIds[1], [
            entry('mémoire', { duplicateException: true }),
          ]);
          expect(rescan._tag).toBe('Failure');
          expect(yield* entryCount).toBe(1);
        }).pipe(Effect.provide(testDatabaseLayer(database.url))),
      ),
    );
  });

  it('rejects one page listing the same word twice', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) =>
        Effect.gen(function* () {
          yield* seedCourse;
          const doubled = yield* importEntries(pageIds[0], [
            entry('mémoire'),
            entry('mémoire.'),
          ]);
          expect(doubled._tag).toBe('Failure');
          expect(
            doubled._tag === 'Failure' &&
              doubled.failure instanceof DuplicateEntryError
              ? doubled.failure.duplicates
              : [],
          ).toEqual(['mémoire.']);
          expect(yield* entryCount).toBe(0);
        }).pipe(Effect.provide(testDatabaseLayer(database.url))),
      ),
    );
  });
});
