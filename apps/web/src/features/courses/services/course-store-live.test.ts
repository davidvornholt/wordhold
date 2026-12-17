import { describe, expect, it } from 'bun:test';
import { Database } from '@wordhold/db/client';
import {
  testDatabaseLayer,
  withMigratedTestDatabase,
} from '@wordhold/db/testing/postgres-test-database';
import { Effect, Layer } from 'effect';
import { seedOwner } from '../../../shared/testing/owner-fixture';
import { CourseDatabaseError } from '../errors/courses-errors';
import { CourseStore } from './course-store';

const ownerId = 'owner';

const courseId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const missingCourseId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const runStoreTest = <A, E>(
  effect: Effect.Effect<A, E, Database | CourseStore>,
) =>
  Effect.runPromise(
    withMigratedTestDatabase((database) => {
      const databaseLayer = testDatabaseLayer(database.url);
      return effect.pipe(
        Effect.provide(CourseStore.live.pipe(Layer.provide(databaseLayer))),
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
});

describe('CourseStore PostgreSQL direction contract', () => {
  it('round-trips settings and distinguishes a missing course', async () => {
    await runStoreTest(
      Effect.gen(function* () {
        yield* seedCourse;
        const store = yield* CourseStore;
        expect(yield* store.readDirections(courseId)).toEqual([
          'to_target',
          'to_native',
          'to_synonym',
          'to_antonym',
        ]);
        expect(yield* store.writeDirections(courseId, ['to_native'])).toBe(
          true,
        );
        expect(yield* store.readDirections(courseId)).toEqual(['to_native']);
        expect(
          yield* store.writeDirections(courseId, [
            'to_target',
            'to_synonym',
            'to_antonym',
          ]),
        ).toBe(true);
        expect(yield* store.readDirections(courseId)).toEqual([
          'to_target',
          'to_synonym',
          'to_antonym',
        ]);
        expect(yield* store.readDirections(missingCourseId)).toBeUndefined();
        expect(
          yield* store.writeDirections(missingCourseId, ['to_target']),
        ).toBe(false);
      }),
    );
  });

  it('leaves synonyms and antonyms out of a subject of terms', async () => {
    await runStoreTest(
      Effect.gen(function* () {
        const sql = yield* Database;
        yield* seedOwner(ownerId);
        yield* sql`
          insert into courses
            (owner_id, id, name, kind, target_language, native_language, directions)
          values
            (${ownerId}, ${courseId}, 'Chemie', 'terms', 'de', 'de', '{to_native}')
        `;
        const store = yield* CourseStore;
        expect(yield* store.readDirections(courseId)).toEqual(['to_native']);
      }),
    );
  });

  it('maps malformed stored directions to a typed read error', async () => {
    await runStoreTest(
      Effect.gen(function* () {
        yield* seedCourse;
        const sql = yield* Database;
        const store = yield* CourseStore;
        yield* sql`
          update courses
          set directions = '{to_target,to_target}'::answer_direction[]
          where id = ${courseId}
        `;
        const result = yield* store
          .readDirections(courseId)
          .pipe(Effect.result);
        const error = result._tag === 'Failure' ? result.failure : undefined;
        expect(result._tag).toBe('Failure');
        expect(error).toBeInstanceOf(CourseDatabaseError);
        expect(error?.operation).toBe('read course directions');
      }),
    );
  });

  it('maps PostgreSQL read and write failures to their operations', async () => {
    await runStoreTest(
      Effect.gen(function* () {
        const sql = yield* Database;
        const store = yield* CourseStore;
        yield* sql`drop table courses cascade`;
        const read = yield* store.readDirections(courseId).pipe(Effect.result);
        const write = yield* store
          .writeDirections(courseId, ['to_target'])
          .pipe(Effect.result);
        const readError = read._tag === 'Failure' ? read.failure : undefined;
        const writeError = write._tag === 'Failure' ? write.failure : undefined;
        expect(read._tag).toBe('Failure');
        expect(write._tag).toBe('Failure');
        expect(readError?.operation).toBe('read course directions');
        expect(writeError?.operation).toBe('write course directions');
      }),
    );
  });
});
