import { describe, expect, it } from 'bun:test';
import { Database } from '@wordhold/db/client';
import type { AnswerDirection } from '@wordhold/db/schema/directions';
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
  unintroducedEntryId,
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

const storeLayer = (url: string) =>
  StudySelectionStore.live.pipe(Layer.provide(testDatabaseLayer(url)));

describe('StudySelectionStore', () => {
  it('saves only the course’s words and finds the selection in that course', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) =>
        Effect.gen(function* () {
          yield* seedIntroducedCardFixture;
          yield* seedOtherCourse;
          const sql = yield* Database;
          const store = yield* StudySelectionStore;
          const selectionId = yield* store.save({
            courseId: fixtureCourseId,
            entryIds: [dueEntryId, firstReviewEntryId, otherCourseEntry],
            directions: ['to_native'],
          });
          if (selectionId === undefined) {
            throw new Error('The selection was not saved.');
          }
          const [row] = yield* sql<{
            readonly entryIds: ReadonlyArray<string>;
            readonly directions: ReadonlyArray<string>;
          }>`
            select entry_ids::text[] as "entryIds",
              directions::text[] as directions
            from study_selections where id = ${selectionId}
          `;
          expect([...(row?.entryIds ?? [])].sort()).toEqual(
            [dueEntryId, firstReviewEntryId].sort(),
          );
          expect(row?.directions).toEqual(['to_native']);
          expect(yield* store.find(fixtureCourseId, selectionId)).toEqual({
            learnsUnaskedDirections: false,
            unlearnedCards: 0,
          });
          expect(yield* store.find(otherCourseId, selectionId)).toBeUndefined();
          expect(
            yield* store.find(fixtureCourseId, missingSelection),
          ).toBeUndefined();
          // Words of another course save nothing.
          expect(
            yield* store.save({
              courseId: fixtureCourseId,
              entryIds: [otherCourseEntry],
            }),
          ).toBeUndefined();
          // Once none of its words is left, it selects nothing.
          yield* sql`
            delete from entries
            where id in (${dueEntryId}, ${firstReviewEntryId})
          `;
          expect(
            yield* store.find(fixtureCourseId, selectionId),
          ).toBeUndefined();
        }).pipe(
          Effect.provide(storeLayer(database.url)),
          Effect.provide(testDatabaseLayer(database.url)),
        ),
      ),
    );
  });

  it('says when learning needs a direction the selection doesn’t ask', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) =>
        Effect.gen(function* () {
          yield* seedIntroducedCardFixture;
          const sql = yield* Database;
          const store = yield* StudySelectionStore;
          const learnsUnasked = (
            directions: ReadonlyArray<AnswerDirection> | undefined,
          ) =>
            Effect.gen(function* () {
              const selectionId = yield* store.save({
                courseId: fixtureCourseId,
                entryIds: [dueEntryId],
                directions,
              });
              const info = yield* store.find(
                fixtureCourseId,
                selectionId ?? missingSelection,
              );
              return info?.learnsUnaskedDirections;
            });
          expect(yield* learnsUnasked(undefined)).toBeFalse();
          expect(yield* learnsUnasked(['to_native', 'to_synonym'])).toBeFalse();
          // Synonyms and antonyms are asked once their word is learned.
          expect(yield* learnsUnasked(['to_synonym'])).toBeTrue();
          // So is a direction the course has switched off.
          yield* sql`
            update courses set directions = '{to_target}'
            where id = ${fixtureCourseId}
          `;
          expect(yield* learnsUnasked(['to_native', 'to_synonym'])).toBeTrue();
        }).pipe(
          Effect.provide(storeLayer(database.url)),
          Effect.provide(testDatabaseLayer(database.url)),
        ),
      ),
    );
  });
});

describe('StudySelectionStore counts and retention', () => {
  it('counts the unlearned cards in the directions the selection asks', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) =>
        Effect.gen(function* () {
          yield* seedIntroducedCardFixture;
          const sql = yield* Database;
          const store = yield* StudySelectionStore;
          yield* sql`
            insert into cards (entry_id, direction)
            values (${dueEntryId}, 'to_synonym')
          `;
          const unlearned = (
            entryIds: ReadonlyArray<string>,
            directions: ReadonlyArray<AnswerDirection> | undefined,
          ) =>
            Effect.gen(function* () {
              const selectionId = yield* store.save({
                courseId: fixtureCourseId,
                entryIds,
                directions,
              });
              const info = yield* store.find(
                fixtureCourseId,
                selectionId ?? missingSelection,
              );
              return info?.unlearnedCards;
            });
          expect(yield* unlearned([unintroducedEntryId], undefined)).toBe(2);
          expect(yield* unlearned([unintroducedEntryId], ['to_native'])).toBe(
            1,
          );
          // The learned word's synonym card waits, its translations don't.
          expect(yield* unlearned([dueEntryId], ['to_synonym'])).toBe(1);
          yield* sql`
            update cards set introduced_at = now()
            where entry_id = ${dueEntryId} and direction = 'to_synonym'
          `;
          expect(yield* unlearned([dueEntryId], ['to_synonym'])).toBe(0);
        }).pipe(
          Effect.provide(storeLayer(database.url)),
          Effect.provide(testDatabaseLayer(database.url)),
        ),
      ),
    );
  });

  it('deletes selections past their retention when it saves a new one', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) =>
        Effect.gen(function* () {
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
            yield* store.find(fixtureCourseId, old?.id ?? missingSelection),
          ).toBeUndefined();
          expect(
            yield* store.find(fixtureCourseId, recent?.id ?? missingSelection),
          ).toBeDefined();
        }).pipe(
          Effect.provide(storeLayer(database.url)),
          Effect.provide(testDatabaseLayer(database.url)),
        ),
      ),
    );
  });
});

describe('StudySelectionStore cards', () => {
  it('keeps only the given cards of the saved words', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) =>
        Effect.gen(function* () {
          yield* seedIntroducedCardFixture;
          const sql = yield* Database;
          const store = yield* StudySelectionStore;
          const cards = yield* sql<{
            readonly id: string;
            readonly entryId: string;
          }>`
            select id, entry_id as "entryId" from cards
            where entry_id in (${dueEntryId}, ${firstReviewEntryId})
              and direction = 'to_native'
          `;
          const dueCard = cards.find((card) => card.entryId === dueEntryId);
          const otherWordCard = cards.find(
            (card) => card.entryId === firstReviewEntryId,
          );
          if (dueCard === undefined || otherWordCard === undefined) {
            throw new Error('The fixture has no such cards.');
          }
          // A card of a word that isn't saved is left out.
          const selectionId = yield* store.save({
            courseId: fixtureCourseId,
            entryIds: [dueEntryId],
            cardIds: [dueCard.id, otherWordCard.id],
          });
          const [row] = yield* sql<{ readonly cardIds: ReadonlyArray<string> }>`
            select card_ids::text[] as "cardIds"
            from study_selections where id = ${selectionId ?? missingSelection}
          `;
          expect(row?.cardIds).toEqual([dueCard.id]);
          // Only cards of other words save nothing, rather than every card.
          expect(
            yield* store.save({
              courseId: fixtureCourseId,
              entryIds: [dueEntryId],
              cardIds: [otherWordCard.id],
            }),
          ).toBeUndefined();
        }).pipe(
          Effect.provide(storeLayer(database.url)),
          Effect.provide(testDatabaseLayer(database.url)),
        ),
      ),
    );
  });
});
