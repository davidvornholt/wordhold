import { describe, expect, it } from 'bun:test';
import { Database } from '@wordhold/db/client';
import {
  testDatabaseLayer,
  withMigratedTestDatabase,
} from '@wordhold/db/testing/postgres-test-database';
import { Effect, Layer } from 'effect';
import {
  dueEntryId,
  firstReviewEntryId,
  fixtureCourseId,
  fixtureOwnerId,
  seedIntroducedCardFixture,
} from '../../../shared/testing/introduced-card-fixture';
import { StudySelectionStore } from './study-selection-store';

const otherCourseEntry = 'f9f9f9f9-f9f9-4f9f-8f9f-f9f9f9f9f9f9';
const missingSelection = 'f8f8f8f8-f8f8-4f8f-8f8f-f8f8f8f8f8f8';
const otherCourseId = 'f7f7f7f7-f7f7-4f7f-8f7f-f7f7f7f7f7f7';
const otherBookId = 'f6f6f6f6-f6f6-4f6f-8f6f-f6f6f6f6f6f6';

// A word of another course of the same owner.
const seedOtherCourse = Effect.gen(function* () {
  const sql = yield* Database;
  yield* sql`
    insert into courses (owner_id, id, name, target_language, directions)
    values (${fixtureOwnerId}, ${otherCourseId}, 'English', 'en', '{to_target}')
  `;
  yield* sql`
    insert into books (id, course_id, name, position)
    values (${otherBookId}, ${otherCourseId}, 'Book', 0)
  `;
  yield* sql`
    insert into entries (id, course_id, book_id, target_text, native_text)
    values (${otherCourseEntry}, ${otherCourseId}, ${otherBookId}, 'word', 'Wort')
  `;
});

describe('StudySelectionStore', () => {
  it('saves only the course’s words and finds the selection in that course', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        return Effect.gen(function* () {
          yield* seedIntroducedCardFixture;
          yield* seedOtherCourse;
          const sql = yield* Database;
          const store = yield* StudySelectionStore;
          const selectionId = yield* store.save({
            courseId: fixtureCourseId,
            entryIds: [dueEntryId, firstReviewEntryId, otherCourseEntry],
            directions: ['to_native'],
          });
          expect(selectionId).toBeString();
          const [row] = yield* sql<{
            readonly entryIds: ReadonlyArray<string>;
            readonly directions: ReadonlyArray<string>;
          }>`
            select entry_ids::text[] as "entryIds",
              directions::text[] as directions
            from study_selections where id = ${selectionId ?? null}
          `;
          expect([...(row?.entryIds ?? [])].sort()).toEqual(
            [dueEntryId, firstReviewEntryId].sort(),
          );
          expect(row?.directions).toEqual(['to_native']);
          expect(
            yield* store.exists(fixtureCourseId, selectionId ?? ''),
          ).toBeTrue();
          expect(
            yield* store.exists(otherCourseId, selectionId ?? ''),
          ).toBeFalse();
          expect(
            yield* store.exists(fixtureCourseId, missingSelection),
          ).toBeFalse();
          // Words of another course save nothing.
          expect(
            yield* store.save({
              courseId: fixtureCourseId,
              entryIds: [otherCourseEntry],
            }),
          ).toBeUndefined();
        }).pipe(
          Effect.provide(
            StudySelectionStore.live.pipe(Layer.provide(databaseLayer)),
          ),
          Effect.provide(databaseLayer),
        );
      }),
    );
  });

  it('deletes selections past their retention when it saves a new one', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        return Effect.gen(function* () {
          yield* seedIntroducedCardFixture;
          const sql = yield* Database;
          const store = yield* StudySelectionStore;
          const [old, recent] = yield* sql<{ readonly id: string }>`
            insert into study_selections (course_id, entry_ids, created_at)
            values
              (${fixtureCourseId}, ${`{${dueEntryId}}`},
                now() - interval '31 days'),
              (${fixtureCourseId}, ${`{${dueEntryId}}`},
                now() - interval '29 days')
            returning id
          `;
          yield* store.save({
            courseId: fixtureCourseId,
            entryIds: [dueEntryId],
          });
          expect(
            yield* store.exists(fixtureCourseId, old?.id ?? ''),
          ).toBeFalse();
          expect(
            yield* store.exists(fixtureCourseId, recent?.id ?? ''),
          ).toBeTrue();
        }).pipe(
          Effect.provide(
            StudySelectionStore.live.pipe(Layer.provide(databaseLayer)),
          ),
          Effect.provide(databaseLayer),
        );
      }),
    );
  });
});
