import { describe, expect, it } from 'bun:test';
import { Database } from '@wordhold/db/client';
import {
  testDatabaseLayer,
  withMigratedTestDatabase,
} from '@wordhold/db/testing/postgres-test-database';
import { Effect, Layer } from 'effect';
import { sessionSectionSize } from '../../../shared/session/section-policy';
import { seedOwner } from '../../../shared/testing/owner-fixture';
import { writeRelatedWords } from '../../../shared/vocabulary/related-words-store';
import { LearningService } from './learning-service';
import { LearningStore } from './learning-store';

const ownerId = 'owner';

const courseA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const courseB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const bookA = 'abababab-abab-4bab-8bab-abababababab';
const bookB = 'babababa-baba-4aba-8aba-babababababa';
const unitA = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const unitB = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const entryA = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const targetCard = '11111111-1111-4111-8111-111111111111';
const nativeCard = '22222222-2222-4222-8222-222222222222';
const remainingBatchCount = 5;
const largeBatchCount = sessionSectionSize + remainingBatchCount;

const seed = Effect.gen(function* () {
  const sql = yield* Database;
  yield* seedOwner(ownerId);
  yield* sql`
    insert into courses (owner_id, id, name, target_language, directions)
    values
      (${ownerId}, ${courseA}, 'French', 'fr', '{to_target}'),
      (${ownerId}, ${courseB}, 'English', 'en', '{to_target,to_native}')
  `;
  yield* sql`
    insert into books (id, course_id, name, position)
    values
      (${bookA}, ${courseA}, 'Book A', 0),
      (${bookB}, ${courseB}, 'Book B', 0)
  `;
  yield* sql`
    insert into units (id, course_id, book_id, name, position)
    values
      (${unitA}, ${courseA}, ${bookA}, 'Unit A', 0),
      (${unitB}, ${courseB}, ${bookB}, 'Unit B', 0)
  `;
  yield* sql`
    insert into entries (
      id, course_id, book_id, unit_id, target_text, native_text
    ) values (
      ${entryA}, ${courseA}, ${bookA}, ${unitA}, 'to look (at)', 'ansehen'
    )
  `;
  yield* sql`
    insert into accepted_answers (
      entry_id, direction, text, normalized, source
    ) values
      (${entryA}, 'to_target', 'to look (at)', 'to look (at)', 'textbook'),
      (${entryA}, 'to_native', 'ansehen', 'ansehen', 'textbook'),
      (${entryA}, 'to_target', 'to watch', 'to watch', 'judge')
  `;
  yield* sql`
    insert into cards (id, entry_id, direction)
    values
      (${targetCard}, ${entryA}, 'to_target'),
      (${nativeCard}, ${entryA}, 'to_native')
  `;
});

const savedSelection = 'f0f0f0f0-f0f0-4f0f-8f0f-f0f0f0f0f0f0';
const nativeOnlySelection = 'f1f1f1f1-f1f1-4f1f-8f1f-f1f1f1f1f1f1';
const relationsSelection = 'f2f2f2f2-f2f2-4f2f-8f2f-f2f2f2f2f2f2';
const switchedOffSelection = 'f3f3f3f3-f3f3-4f3f-8f3f-f3f3f3f3f3f3';

describe('Learning selection store live', () => {
  it('loads only selected vocabulary from the matching course', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        const serviceLayer = LearningService.layer.pipe(
          Layer.provide(LearningStore.live.pipe(Layer.provide(databaseLayer))),
        );
        return Effect.gen(function* () {
          yield* seed.pipe(Effect.provide(databaseLayer));
          const sql = yield* Database.pipe(Effect.provide(databaseLayer));
          yield* sql`
            insert into study_selections (id, course_id, entry_ids)
            values (${savedSelection}, ${courseA}, ${`{${entryA}}`})
          `;
          const service = yield* LearningService;
          const selection = yield* service.getSelection(courseA, {
            selectionId: savedSelection,
          });
          expect(selection.directions).toEqual([
            { direction: 'to_target', unintroduced: 1 },
          ]);
          expect(selection.items).toEqual([
            expect.objectContaining({ cardId: targetCard }),
          ]);
          const wrongCourse = yield* service.getSelection(courseB, {
            selectionId: savedSelection,
          });
          expect(wrongCourse.items).toEqual([]);
        }).pipe(Effect.provide(serviceLayer));
      }),
    );
  });

  it('learns a saved selection only in the directions it names', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        const serviceLayer = LearningService.layer.pipe(
          Layer.provide(LearningStore.live.pipe(Layer.provide(databaseLayer))),
        );
        return Effect.gen(function* () {
          yield* seed.pipe(Effect.provide(databaseLayer));
          const sql = yield* Database.pipe(Effect.provide(databaseLayer));
          yield* sql`
            update courses set directions = '{to_target,to_native}'
            where id = ${courseA}
          `;
          yield* sql`
            insert into study_selections (id, course_id, entry_ids, directions)
            values
              (${savedSelection}, ${courseA}, ${`{${entryA}}`}, null),
              (${nativeOnlySelection}, ${courseA}, ${`{${entryA}}`},
                '{to_native}')
          `;
          const service = yield* LearningService;
          const open = yield* service.getSelection(courseA, {
            selectionId: savedSelection,
          });
          expect(open.directions.map(({ direction }) => direction)).toEqual([
            'to_target',
            'to_native',
          ]);
          const nativeOnly = yield* service.getSelection(courseA, {
            selectionId: nativeOnlySelection,
          });
          expect(nativeOnly.directions).toEqual([
            { direction: 'to_native', unintroduced: 1 },
          ]);
          expect(nativeOnly.items).toEqual([
            expect.objectContaining({ cardId: nativeCard }),
          ]);
          // Synonyms and antonyms come with their word, so a selection of
          // only those learns the word in every direction the course learns.
          // So does one whose translation direction the course switched off.
          yield* sql`
            insert into study_selections (id, course_id, entry_ids, directions)
            values
              (${relationsSelection}, ${courseA}, ${`{${entryA}}`},
                '{to_synonym}'),
              (${switchedOffSelection}, ${courseA}, ${`{${entryA}}`},
                '{to_native,to_antonym}')
          `;
          const relations = yield* service.getSelection(courseA, {
            selectionId: relationsSelection,
          });
          expect(
            relations.directions.map(({ direction }) => direction),
          ).toEqual(['to_target', 'to_native']);
          yield* sql`
            update courses set directions = '{to_target}' where id = ${courseA}
          `;
          const switchedOff = yield* service.getSelection(courseA, {
            selectionId: switchedOffSelection,
          });
          expect(switchedOff.directions).toEqual([
            { direction: 'to_target', unintroduced: 1 },
          ]);
          // Without synonyms or antonyms, a selection keeps to its own
          // directions even then.
          const stillNativeOnly = yield* service.getSelection(courseA, {
            selectionId: nativeOnlySelection,
          });
          expect(stillNativeOnly.items).toEqual([]);
        }).pipe(Effect.provide(serviceLayer));
      }),
    );
  });
});

describe('Synonyms and antonyms in the learning pass', () => {
  it('leaves them out of the pass and asks them once their word is learned', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        const serviceLayer = LearningService.layer.pipe(
          Layer.provide(LearningStore.live.pipe(Layer.provide(databaseLayer))),
        );
        return Effect.gen(function* () {
          const sql = yield* Database;
          yield* seed;
          yield* writeRelatedWords(sql, [
            {
              courseId: courseA,
              entryId: entryA,
              synonyms: ['to watch', 'to view'],
              antonyms: null,
            },
          ]);
          const service = yield* LearningService;
          const pass = yield* service.getPass(courseA, { unitId: unitA });
          expect(pass.directions).toEqual([
            { direction: 'to_target', unintroduced: 1 },
          ]);
          expect(pass.items.map((item) => item.cardId)).toEqual([targetCard]);
          const [synonymCard] = yield* sql<{ readonly id: string }>`
            select id from cards
            where entry_id = ${entryA} and direction = 'to_synonym'
          `;
          const onItsOwn = yield* service
            .introduce(courseA, synonymCard?.id ?? '')
            .pipe(Effect.flip);
          expect(onItsOwn._tag).toBe('LearningCardNotFoundError');

          yield* service.introduce(courseA, targetCard);
          // A list added to a learned word is asked right away.
          yield* writeRelatedWords(sql, [
            {
              courseId: courseA,
              entryId: entryA,
              synonyms: ['to watch', 'to view'],
              antonyms: ['to ignore'],
            },
          ]);
          const cards = yield* sql<{
            readonly direction: string;
            readonly introducedAt: Date | null;
          }>`
            select direction, introduced_at as "introducedAt" from cards
            where entry_id = ${entryA} order by direction
          `;
          const learnedAt = cards.at(0)?.introducedAt;
          expect(learnedAt).toBeInstanceOf(Date);
          expect(cards).toEqual([
            { direction: 'to_target', introducedAt: learnedAt ?? null },
            { direction: 'to_native', introducedAt: null },
            { direction: 'to_synonym', introducedAt: learnedAt ?? null },
            { direction: 'to_antonym', introducedAt: learnedAt ?? null },
          ]);
        }).pipe(Effect.provide(serviceLayer), Effect.provide(databaseLayer));
      }),
    );
  });
});

describe('LearningStore live', () => {
  it('introduces only enabled card directions and offers a direction enabled later', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        const serviceLayer = LearningService.layer.pipe(
          Layer.provide(LearningStore.live.pipe(Layer.provide(databaseLayer))),
        );
        return Effect.gen(function* () {
          yield* seed.pipe(Effect.provide(databaseLayer));
          const service = yield* LearningService;
          const pass = yield* service.getPass(courseA, { unitId: unitA });
          expect(pass.name).toBe('Unit A');
          expect(pass.items).toHaveLength(1);
          expect(pass.directions).toEqual([
            { direction: 'to_target', unintroduced: 1 },
          ]);
          expect(pass.items[0]).toMatchObject({
            cardId: targetCard,
            direction: 'to_target',
            textbookAnswers: ['to look (at)'],
          });

          yield* service.introduce(courseA, targetCard);
          yield* service.introduce(courseA, targetCard);
          const cards = yield* Effect.gen(function* () {
            const sql = yield* Database;
            return yield* sql<{
              readonly direction: string;
              readonly introducedAt: Date | null;
            }>`
              select direction, introduced_at as "introducedAt"
              from cards where entry_id = ${entryA}
              order by direction
            `;
          }).pipe(Effect.provide(databaseLayer));
          expect(cards).toHaveLength(2);
          expect(cards).toContainEqual({
            direction: 'to_target',
            introducedAt: expect.any(Date),
          });
          expect(cards).toContainEqual({
            direction: 'to_native',
            introducedAt: null,
          });

          yield* Effect.gen(function* () {
            const sql = yield* Database;
            yield* sql`
              update courses set directions = '{to_target,to_native}'
              where id = ${courseA}
            `;
          }).pipe(Effect.provide(databaseLayer));
          const reversePass = yield* service.getPass(courseA, {
            unitId: unitA,
          });
          expect(reversePass.directions).toEqual([
            { direction: 'to_native', unintroduced: 1 },
          ]);
          expect(reversePass.items).toEqual([
            expect.objectContaining({
              cardId: nativeCard,
              direction: 'to_native',
              textbookAnswers: ['ansehen'],
            }),
          ]);
        }).pipe(Effect.provide(serviceLayer));
      }),
    );
  });
});

describe('LearningStore live places', () => {
  it('refuses a unit or card from another course', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        const serviceLayer = LearningService.layer.pipe(
          Layer.provide(LearningStore.live.pipe(Layer.provide(databaseLayer))),
        );
        return Effect.gen(function* () {
          yield* seed.pipe(Effect.provide(databaseLayer));
          const service = yield* LearningService;
          const wrongCourse = yield* Effect.result(
            service.getPass(courseB, { unitId: unitA }),
          );
          const wrongCourseCard = yield* Effect.result(
            service.introduce(courseB, targetCard),
          );
          expect(
            wrongCourse._tag === 'Failure' && wrongCourse.failure._tag,
          ).toBe('LearningPlaceNotFoundError');
          expect(
            wrongCourseCard._tag === 'Failure' && wrongCourseCard.failure._tag,
          ).toBe('LearningCardNotFoundError');
        }).pipe(Effect.provide(serviceLayer));
      }),
    );
  });

  it("keeps a book's own words apart from its units' words, and the whole course together", async () => {
    const directEntry = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        const serviceLayer = LearningService.layer.pipe(
          Layer.provide(LearningStore.live.pipe(Layer.provide(databaseLayer))),
        );
        return Effect.gen(function* () {
          yield* seed.pipe(Effect.provide(databaseLayer));
          yield* Effect.gen(function* () {
            const sql = yield* Database;
            yield* sql`
              insert into entries (
                id, course_id, book_id, target_text, native_text
              ) values (
                ${directEntry}, ${courseA}, ${bookA}, 'to stare', 'starren'
              )
            `;
            yield* sql`
              insert into cards (entry_id, direction)
              values (${directEntry}, 'to_target')
            `;
          }).pipe(Effect.provide(databaseLayer));
          const service = yield* LearningService;

          const bookPass = yield* service.getPass(courseA, { bookId: bookA });
          expect(bookPass.name).toBe('Book A');
          expect(bookPass.items.map((item) => item.entryId)).toEqual([
            directEntry,
          ]);
          const unitPass = yield* service.getPass(courseA, { unitId: unitA });
          expect(unitPass.items.map((item) => item.entryId)).toEqual([entryA]);
          const wrongCourse = yield* Effect.result(
            service.getPass(courseB, { bookId: bookA }),
          );
          expect(
            wrongCourse._tag === 'Failure' && wrongCourse.failure._tag,
          ).toBe('LearningPlaceNotFoundError');
          const coursePass = yield* service.getPass(courseA, null);
          expect(coursePass.name).toBe('French');
          expect(coursePass.items.map((item) => item.entryId)).toEqual([
            entryA,
            directEntry,
          ]);
          const missingCourse = yield* Effect.result(
            service.getPass(unitA, null),
          );
          expect(
            missingCourse._tag === 'Failure' && missingCourse.failure._tag,
          ).toBe('LearningPlaceNotFoundError');
        }).pipe(Effect.provide(serviceLayer));
      }),
    );
  });
});

describe('LearningStore live sections', () => {
  it('loads at most one section per direction and retains the remaining count', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        const serviceLayer = LearningService.layer.pipe(
          Layer.provide(LearningStore.live.pipe(Layer.provide(databaseLayer))),
        );
        return Effect.gen(function* () {
          yield* seed.pipe(Effect.provide(databaseLayer));
          yield* Effect.gen(function* () {
            const sql = yield* Database;
            yield* sql`
              insert into entries (
                id, course_id, book_id, unit_id, target_text, native_text
              )
              select (
                  '30000000-0000-4000-8000-' || lpad(n::text, 12, '0')
                )::uuid,
                ${courseB}, ${bookB}, ${unitB}, 'target ' || n, 'native ' || n
              from generate_series(1, ${largeBatchCount}) as n
            `;
            yield* sql`
              insert into cards (entry_id, direction)
              select e.id, d.direction
              from entries e
              cross join unnest(
                array['to_target', 'to_native']::answer_direction[]
              ) as d(direction)
              where e.unit_id = ${unitB}
            `;
          }).pipe(Effect.provide(databaseLayer));

          const service = yield* LearningService;
          const first = yield* service.getPass(courseB, { unitId: unitB });
          expect(first.directions).toEqual([
            { direction: 'to_target', unintroduced: largeBatchCount },
            { direction: 'to_native', unintroduced: largeBatchCount },
          ]);
          const targetItems = first.items.filter(
            (item) => item.direction === 'to_target',
          );
          expect(targetItems).toHaveLength(sessionSectionSize);

          yield* Effect.forEach(
            targetItems,
            (item) => service.introduce(courseB, item.cardId),
            { concurrency: 'unbounded' },
          );
          const second = yield* service.getPass(courseB, { unitId: unitB });
          expect(
            second.items.filter((item) => item.direction === 'to_target'),
          ).toHaveLength(remainingBatchCount);
          expect(second.directions).toContainEqual({
            direction: 'to_target',
            unintroduced: remainingBatchCount,
          });
        }).pipe(Effect.provide(serviceLayer));
      }),
    );
  });
});
