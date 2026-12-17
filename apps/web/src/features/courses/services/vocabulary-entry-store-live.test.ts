import { describe, expect, it } from 'bun:test';
import { Database } from '@wordhold/db/client';
import {
  testDatabaseLayer,
  withMigratedTestDatabase,
} from '@wordhold/db/testing/postgres-test-database';
import { Effect, Layer, Result } from 'effect';
import { seedOwner } from '../../../shared/testing/owner-fixture';
import { CourseStore } from './course-store';
import { VocabularyEntryStore } from './vocabulary-entry-store';

const ownerId = 'owner';

const courseId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const unitId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const otherUnitId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const missingUnitId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const bookId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const otherBookId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const directionsPerEntry = 2;
// "vous", its casing variant "Vous", and "merci" filed directly in a book.
const storedWords = 3;

const runStoreTest = <A, E>(
  effect: Effect.Effect<A, E, Database | VocabularyEntryStore | CourseStore>,
) =>
  Effect.runPromise(
    withMigratedTestDatabase((database) => {
      const databaseLayer = testDatabaseLayer(database.url);
      return effect.pipe(
        Effect.provide(
          Layer.mergeAll(
            VocabularyEntryStore.live.pipe(Layer.provide(databaseLayer)),
            CourseStore.live.pipe(Layer.provide(databaseLayer)),
          ),
        ),
        Effect.provide(databaseLayer),
      );
    }),
  );

const seedCourse = Effect.gen(function* () {
  const sql = yield* Database;
  yield* seedOwner(ownerId);
  yield* sql`
    insert into courses (owner_id, id, name, target_language)
    values (${ownerId}, ${courseId}, 'French', 'fr')
  `;
  yield* sql`
    insert into books (id, course_id, name, position)
    values (${bookId}, ${courseId}, 'Découvertes 3', 0),
      (${otherBookId}, ${courseId}, 'Découvertes 4', 1)
  `;
  yield* sql`
    insert into units (id, course_id, book_id, name, position)
    values (${unitId}, ${courseId}, ${bookId}, 'Unité 1', 0),
      (${otherUnitId}, ${courseId}, ${otherBookId}, 'Unité 1', 0)
  `;
});

const word = (targetText: string, nativeText = `Deutsch ${targetText}`) => ({
  courseId,
  bookId,
  unitId: unitId as string | null,
  targetText,
  nativeText,
});

// The rows an entry brings along: its place, cards, answers and example.
const storedCompanions = (entryId: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const entries = yield* sql<{
      readonly pageId: string | null;
      readonly bookId: string;
      readonly unitId: string | null;
    }>`select page_id as "pageId", book_id as "bookId", unit_id as "unitId" from entries where id = ${entryId}`;
    const cards = yield* sql<{
      readonly direction: string;
    }>`select direction from cards where entry_id = ${entryId}`;
    const answers = yield* sql<{
      readonly text: string;
    }>`select text from accepted_answers where entry_id = ${entryId} order by text`;
    const examples = yield* sql<{
      readonly targetText: string;
      readonly source: string;
    }>`select target_text as "targetText", source from entry_examples where entry_id = ${entryId}`;
    return {
      entries,
      directions: cards.map((card) => card.direction).sort(),
      answers: answers.map((answer) => answer.text),
      examples,
    };
  });

describe('VocabularyEntryStore PostgreSQL contract', () => {
  it('stores a typed entry with the same companions an import creates', async () => {
    await runStoreTest(
      Effect.gen(function* () {
        yield* seedCourse;
        const store = yield* VocabularyEntryStore;
        const created = yield* store.create({
          ...word('la mémoire', 'die Erinnerung'),
          example: {
            targetText: 'Ce voyage est un bon souvenir.',
            nativeText: 'Diese Reise ist eine schöne Erinnerung.',
            source: 'textbook',
          },
        });
        expect(created.kind).toBe('created');
        const entryId = created.kind === 'created' ? created.entryId : '';
        expect(yield* storedCompanions(entryId)).toEqual({
          entries: [{ pageId: null, bookId, unitId }],
          directions: ['to_native', 'to_target'],
          answers: ['die Erinnerung', 'la mémoire'],
          examples: [
            {
              targetText: 'Ce voyage est un bon souvenir.',
              source: 'textbook',
            },
          ],
        });
        const listed = yield* Effect.flatMap(CourseStore, (courses) =>
          courses.listVocabulary(courseId),
        );
        expect(listed).toHaveLength(1);
        expect(listed[0]?.cards).toHaveLength(directionsPerEntry);
        expect(listed[0]?.example?.nativeText).toBe(
          'Diese Reise ist eine schöne Erinnerung.',
        );
      }),
    );
  });

  it('refuses an exact repeat anywhere in the course but stores a casing variant', async () => {
    await runStoreTest(
      Effect.gen(function* () {
        yield* seedCourse;
        const sql = yield* Database;
        const store = yield* VocabularyEntryStore;
        expect((yield* store.create(word('vous'))).kind).toBe('created');
        expect((yield* store.create(word('vous'))).kind).toBe('duplicate');
        expect((yield* store.create(word(' vous! '))).kind).toBe('duplicate');
        expect((yield* store.create(word('Vous'))).kind).toBe('created');
        expect(
          yield* store.create({
            ...word('vous'),
            bookId: otherBookId,
            unitId: otherUnitId,
          }),
        ).toEqual({ kind: 'duplicate', location: 'Découvertes 3 · Unité 1' });
        const directWord = {
          ...word('merci'),
          bookId: otherBookId,
          unitId: null,
        };
        expect((yield* store.create(directWord)).kind).toBe('created');
        expect(yield* store.create(word('merci'))).toEqual({
          kind: 'duplicate',
          location: 'Découvertes 4',
        });
        const count = yield* sql<{
          readonly count: number;
        }>`select count(*)::int as count from entries`;
        expect(count[0]?.count).toBe(storedWords);
      }),
    );
  });
});

describe('VocabularyEntryStore PostgreSQL places', () => {
  it('reports a book or unit that does not belong to the course without writing', async () => {
    await runStoreTest(
      Effect.gen(function* () {
        yield* seedCourse;
        const sql = yield* Database;
        const store = yield* VocabularyEntryStore;
        yield* sql`
          insert into courses (owner_id, id, name, target_language)
          values (${ownerId}, ${missingUnitId}, 'Spanish', 'es')
        `;
        const foreignUnit = yield* sql<{ readonly id: string }>`
          with book as (
            insert into books (course_id, name, position)
            values (${missingUnitId}, 'Encuentros', 0)
            returning id, course_id
          )
          insert into units (course_id, book_id, name, position)
          select course_id, id, 'Unidad 1', 0 from book
          returning id
        `;
        const result = yield* store.create({
          ...word('hola'),
          unitId: foreignUnit[0]?.id ?? missingUnitId,
        });
        expect(result.kind).toBe('place-missing');
        const missing = yield* store.create({
          ...word('hola'),
          unitId: missingUnitId,
        });
        expect(missing.kind).toBe('place-missing');
        const otherBooksUnit = yield* store.create({
          ...word('hola'),
          unitId: otherUnitId,
        });
        expect(otherBooksUnit.kind).toBe('place-missing');
        const missingBook = yield* store.create({
          ...word('hola'),
          bookId: missingUnitId,
          unitId: null,
        });
        expect(missingBook.kind).toBe('place-missing');
        const count = yield* sql<{
          readonly count: number;
        }>`select count(*)::int as count from entries`;
        expect(count[0]?.count).toBe(0);
      }),
    );
  });

  it('reads the course language and records pronunciation audio', async () => {
    await runStoreTest(
      Effect.gen(function* () {
        yield* seedCourse;
        const sql = yield* Database;
        const store = yield* VocabularyEntryStore;
        expect(yield* store.readCourse(courseId)).toEqual({
          kind: 'language',
          targetLanguage: 'fr',
        });
        expect(yield* store.readCourse(missingUnitId)).toBeUndefined();
        const created = yield* store.create(word('bonjour'));
        const entryId = created.kind === 'created' ? created.entryId : '';
        yield* store.storeAudio(
          entryId,
          'bonjour',
          'fr-voice',
          'audio/first.mp3',
        );
        yield* store.storeAudio(
          entryId,
          'bonjour',
          'fr-voice',
          'audio/second.mp3',
        );
        const audio = yield* sql<{
          readonly path: string;
        }>`select path from entry_audio where entry_id = ${entryId}`;
        expect(audio).toEqual([{ path: 'audio/second.mp3' }]);
        // The recording speaks a word the entry no longer holds.
        const stale = yield* store
          .storeAudio(entryId, 'salut', 'fr-voice', 'audio/third.mp3')
          .pipe(Effect.result);
        expect(Result.isFailure(stale)).toBe(true);
        expect(yield* sql`select path from entry_audio`).toEqual([
          { path: 'audio/second.mp3' },
        ]);
      }),
    );
  });
});
