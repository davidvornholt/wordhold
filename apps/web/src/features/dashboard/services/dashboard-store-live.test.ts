import { describe, expect, it } from 'bun:test';
import { Database } from '@wordhold/db/client';
import {
  testDatabaseLayer,
  withMigratedTestDatabase,
} from '@wordhold/db/testing/postgres-test-database';
import { Effect, Layer } from 'effect';
import { ratings } from '../../../shared/grading/rating';
import {
  dueEntryId,
  fixtureBookId,
  fixtureCourseId,
  fixtureNow,
  fixtureOwnerId,
  fixtureUnitId,
  seedIntroducedCardFixture,
} from '../../../shared/testing/introduced-card-fixture';
import { seedOwner } from '../../../shared/testing/owner-fixture';
import { DashboardStore } from './dashboard-store';

describe('DashboardStore introduction contract', () => {
  it('separates unintroduced entries from first reviews and due cards', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        return Effect.gen(function* () {
          yield* seedIntroducedCardFixture;
          const store = yield* DashboardStore;
          const counts = yield* store.courseCounts(fixtureOwnerId, fixtureNow);
          expect(counts).toContainEqual({
            courseId: fixtureCourseId,
            due: 1,
            firstReviews: 2,
            ready: 3,
            unintroduced: 1,
            entries: 3,
            known: 1,
            nextDueAt: new Date('2026-08-21T12:00:00.000Z'),
            directions: expect.any(Array),
          });
        }).pipe(
          Effect.provide(
            DashboardStore.live.pipe(Layer.provide(databaseLayer)),
          ),
          Effect.provide(databaseLayer),
        );
      }),
    );
  });

  it('filters disabled directions and restores them without touching cards', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        return Effect.gen(function* () {
          yield* seedIntroducedCardFixture;
          const sql = yield* Database;
          const store = yield* DashboardStore;
          const before = yield* sql<{
            readonly direction: string;
            readonly dueAt: unknown;
            readonly id: string;
            readonly introducedAt: unknown;
            readonly revision: number;
            readonly state: string;
          }>`
            select id, direction, revision, state,
              due_at as "dueAt", introduced_at as "introducedAt"
            from cards order by id
          `;

          yield* sql`
            update courses
            set directions = '{to_native}'::answer_direction[]
            where id = ${fixtureCourseId}
          `;
          expect(
            yield* store.courseCounts(fixtureOwnerId, fixtureNow),
          ).toContainEqual({
            courseId: fixtureCourseId,
            due: 0,
            firstReviews: 1,
            ready: 1,
            unintroduced: 1,
            entries: 3,
            known: 1,
            nextDueAt: new Date('2026-08-21T12:00:00.000Z'),
            directions: expect.any(Array),
          });

          yield* sql`
            update courses
            set directions = '{to_target,to_native}'::answer_direction[]
            where id = ${fixtureCourseId}
          `;
          expect(
            yield* store.courseCounts(fixtureOwnerId, fixtureNow),
          ).toContainEqual({
            courseId: fixtureCourseId,
            due: 1,
            firstReviews: 2,
            ready: 3,
            unintroduced: 1,
            entries: 3,
            known: 1,
            nextDueAt: new Date('2026-08-21T12:00:00.000Z'),
            directions: expect.any(Array),
          });
          const after = yield* sql<(typeof before)[number]>`
            select id, direction, revision, state,
              due_at as "dueAt", introduced_at as "introducedAt"
            from cards order by id
          `;
          expect(after).toEqual(before);
        }).pipe(
          Effect.provide(
            DashboardStore.live.pipe(Layer.provide(databaseLayer)),
          ),
          Effect.provide(databaseLayer),
        );
      }),
    );
  });
});

const fixtureKnownCount = (
  counts: ReadonlyArray<{ readonly courseId: string; readonly known: number }>,
) => counts.find((course) => course.courseId === fixtureCourseId)?.known;

describe('DashboardStore known-entry contract', () => {
  it('counts an entry as known only when every enabled direction is in review', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        return Effect.gen(function* () {
          yield* seedIntroducedCardFixture;
          const sql = yield* Database;
          const store = yield* DashboardStore;
          const known = () =>
            Effect.map(
              store.courseCounts(fixtureOwnerId, fixtureNow),
              fixtureKnownCount,
            );

          yield* sql`
            update cards set state = 'relearning'
            where entry_id = ${dueEntryId} and direction = 'to_target'
          `;
          expect(yield* known()).toBe(0);

          yield* sql`
            update courses
            set directions = '{to_native}'::answer_direction[]
            where id = ${fixtureCourseId}
          `;
          expect(yield* known()).toBe(1);
        }).pipe(
          Effect.provide(
            DashboardStore.live.pipe(Layer.provide(databaseLayer)),
          ),
          Effect.provide(databaseLayer),
        );
      }),
    );
  });
});

describe('DashboardStore practiced-day contract', () => {
  it('buckets answers into owner-local days and drops older ones', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        return Effect.gen(function* () {
          yield* seedIntroducedCardFixture;
          const sql = yield* Database;
          const store = yield* DashboardStore;
          const cardRows = yield* sql<{ readonly id: string }>`
            select id from cards where entry_id = ${dueEntryId} limit 1
          `;
          const cardId = cardRows.at(0)?.id;
          if (cardId === undefined) {
            throw new Error('Expected the seeded due card.');
          }
          yield* sql`
            insert into reviews (card_id, reviewed_at, rating, mode, answer_text)
            values
              (${cardId}, ${new Date('2026-08-19T22:30:00.000Z')}, ${ratings.good}, 'scheduled', 'a'),
              (${cardId}, ${new Date('2026-08-20T06:00:00.000Z')}, ${ratings.good}, 'scheduled', 'b'),
              (${cardId}, ${new Date('2026-08-01T12:00:00.000Z')}, ${ratings.good}, 'scheduled', 'c')
          `;

          const days = yield* store.practicedDays(
            fixtureOwnerId,
            new Date('2026-08-10T00:00:00.000Z'),
            'Europe/Berlin',
          );
          expect([...days].sort()).toEqual(['2026-08-20']);

          const utcDays = yield* store.practicedDays(
            fixtureOwnerId,
            new Date('2026-08-10T00:00:00.000Z'),
            'UTC',
          );
          expect([...utcDays].sort()).toEqual(['2026-08-19', '2026-08-20']);
        }).pipe(
          Effect.provide(
            DashboardStore.live.pipe(Layer.provide(databaseLayer)),
          ),
          Effect.provide(databaseLayer),
        );
      }),
    );
  });
});

describe('DashboardStore fragile-entry contract', () => {
  it('hides fragile entries when all failures are in disabled directions', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        return Effect.gen(function* () {
          yield* seedIntroducedCardFixture;
          const sql = yield* Database;
          const store = yield* DashboardStore;
          const targetCard = yield* sql<{ readonly id: string }>`
            select c.id
            from cards c
            join entries e on e.id = c.entry_id
            where e.id = ${dueEntryId} and c.direction = 'to_target'
          `;
          const card = targetCard.at(0);
          if (card === undefined) {
            throw new Error('Expected the seeded target card.');
          }
          yield* sql`
            insert into reviews
              (card_id, reviewed_at, rating, mode, answer_text)
            values
              (${card.id}, now(), ${ratings.again}, 'scheduled', 'falsch'),
              (${card.id}, now(), ${ratings.again}, 'scheduled', 'immer noch falsch')
          `;

          expect(
            yield* store.fragileEntries(fixtureOwnerId, fixtureNow),
          ).toContainEqual(
            expect.objectContaining({
              entryId: dueEntryId,
              courseKind: 'language',
              failures: 2,
            }),
          );

          yield* sql`
            update courses
            set directions = '{to_native}'::answer_direction[]
            where id = ${fixtureCourseId}
          `;
          expect(
            yield* store.fragileEntries(fixtureOwnerId, fixtureNow),
          ).not.toContainEqual(
            expect.objectContaining({ entryId: dueEntryId }),
          );

          yield* sql`
            update courses
            set directions = '{to_target,to_native}'::answer_direction[]
            where id = ${fixtureCourseId}
          `;
          expect(
            yield* store.fragileEntries(fixtureOwnerId, fixtureNow),
          ).toContainEqual(
            expect.objectContaining({ entryId: dueEntryId, failures: 2 }),
          );
        }).pipe(
          Effect.provide(
            DashboardStore.live.pipe(Layer.provide(databaseLayer)),
          ),
          Effect.provide(databaseLayer),
        );
      }),
    );
  });
});

describe('DashboardStore fragile-entry sides', () => {
  const dayEnd = new Date('2026-08-21T12:00:00.000Z');
  const later = new Date('2026-08-21T12:00:01.000Z');

  // Two misses on the entry's card that asks for the foreign side, whose
  // card that asks for the German side is due exactly at dayEnd.
  const seedMissed = Effect.gen(function* () {
    yield* seedIntroducedCardFixture;
    const sql = yield* Database;
    yield* sql`
      insert into reviews (card_id, reviewed_at, rating, mode, answer_text)
      select c.id, now(), ${ratings.again}, 'scheduled', 'falsch'
      from cards c, generate_series(1, 2)
      where c.entry_id = ${dueEntryId} and c.direction = 'to_target'
    `;
    yield* sql`
      update courses
      set directions = '{to_target,to_native}'::answer_direction[]
      where id = ${fixtureCourseId}
    `;
  });

  const sidesAt = (end: Date) =>
    Effect.gen(function* () {
      const store = yield* DashboardStore;
      const entry = (yield* store.fragileEntries(fixtureOwnerId, end)).find(
        (fragile) => fragile.entryId === dueEntryId,
      );
      return entry === undefined
        ? undefined
        : {
            native: entry.nativeAskedToday,
            target: entry.targetAskedToday,
          };
    });

  const run = <A, E>(effect: Effect.Effect<A, E, Database | DashboardStore>) =>
    Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        return effect.pipe(
          Effect.provide(
            DashboardStore.live.pipe(Layer.provide(databaseLayer)),
          ),
          Effect.provide(databaseLayer),
        );
      }),
    );

  it('counts a card due before the end of the day, a first review, and only enabled directions', async () => {
    await run(
      Effect.gen(function* () {
        yield* seedMissed;
        const sql = yield* Database;
        expect(yield* sidesAt(dayEnd)).toEqual({ native: false, target: true });
        expect(yield* sidesAt(later)).toBeUndefined();

        // The card that asks for the foreign side waits until tomorrow, and
        // the other one for its first review.
        yield* sql`
          update cards set due_at = ${later}
          where entry_id = ${dueEntryId} and direction = 'to_target'
        `;
        yield* sql`
          update cards set state = 'new', due_at = null
          where entry_id = ${dueEntryId} and direction = 'to_native'
        `;
        expect(yield* sidesAt(dayEnd)).toEqual({ native: true, target: false });

        yield* sql`
          update cards set introduced_at = null
          where entry_id = ${dueEntryId} and direction = 'to_native'
        `;
        expect(yield* sidesAt(dayEnd)).toEqual({
          native: false,
          target: false,
        });

        yield* sql`
          update cards set introduced_at = ${fixtureNow}
          where entry_id = ${dueEntryId} and direction = 'to_native'
        `;
        yield* sql`
          update courses set directions = '{to_target}'::answer_direction[]
          where id = ${fixtureCourseId}
        `;
        expect(yield* sidesAt(dayEnd)).toEqual({
          native: false,
          target: false,
        });
      }),
    );
  });

  it('leaves out a word asked both ways today before the limit', async () => {
    await run(
      Effect.gen(function* () {
        yield* seedMissed;
        const sql = yield* Database;
        expect(yield* sidesAt(later)).toBeUndefined();

        // More words with more misses than the limit, none of them asked
        // today, push the entry out.
        yield* sql`
          with added as (
            insert into entries (course_id, book_id, unit_id, target_text, native_text)
            select ${fixtureCourseId}, ${fixtureBookId}, ${fixtureUnitId},
              'mot ' || n, 'Wort ' || n
            from generate_series(1, 8) as n
            returning id
          ), carded as (
            insert into cards (entry_id, direction, introduced_at, state, due_at)
            select id, 'to_target', ${fixtureNow}, 'review', ${later}
            from added
            returning id
          )
          insert into reviews (card_id, reviewed_at, rating, mode, answer_text)
          select carded.id, now(), ${ratings.again}, 'scheduled', 'falsch'
          from carded, generate_series(1, 3)
        `;
        expect(yield* sidesAt(dayEnd)).toBeUndefined();

        // Asked both ways today, those words give their places back.
        yield* sql`
          insert into cards (entry_id, direction, introduced_at, state, due_at)
          select e.id, 'to_native', ${fixtureNow}, 'new', null
          from entries e
          where e.target_text like 'mot %'
        `;
        yield* sql`
          update cards set due_at = ${fixtureNow}
          where entry_id in (
            select id from entries where target_text like 'mot %'
          )
        `;
        expect(yield* sidesAt(dayEnd)).toEqual({
          native: false,
          target: true,
        });
      }),
    );
  });
});

const otherOwnerId = 'other-owner';
const otherCourseId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

const courseIds = (counts: ReadonlyArray<{ readonly courseId: string }>) =>
  counts.map((course) => course.courseId);

describe('DashboardStore owner contract', () => {
  it('shows each person only their own courses and answers', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        return Effect.gen(function* () {
          yield* seedIntroducedCardFixture;
          yield* seedOwner(otherOwnerId);
          const sql = yield* Database;
          const store = yield* DashboardStore;
          yield* sql`
            insert into courses (id, owner_id, name, target_language)
            values (${otherCourseId}, ${otherOwnerId}, 'Spanisch', 'es')
          `;
          const [card] = yield* sql<{ readonly id: string }>`
            select id from cards
            where entry_id = ${dueEntryId} and direction = 'to_target'
          `;
          if (card === undefined) {
            throw new Error('Expected the seeded target card.');
          }
          yield* sql`
            insert into reviews (card_id, reviewed_at, rating, mode, answer_text)
            values
              (${card.id}, now(), ${ratings.again}, 'scheduled', 'falsch'),
              (${card.id}, now(), ${ratings.again}, 'scheduled', 'immer noch falsch')
          `;
          const hour = 60 * 60 * 1000;
          const now = Date.now();
          const start = new Date(now - hour);
          const end = new Date(now + hour);

          expect(
            (yield* store.courses(otherOwnerId)).map((course) => course.id),
          ).toEqual([otherCourseId]);
          expect(
            courseIds(yield* store.courseCounts(fixtureOwnerId, fixtureNow)),
          ).toEqual([fixtureCourseId]);
          expect(
            courseIds(yield* store.courseCounts(otherOwnerId, fixtureNow)),
          ).toEqual([otherCourseId]);
          expect(
            yield* store.fragileEntries(fixtureOwnerId, fixtureNow),
          ).toHaveLength(1);
          expect(yield* store.fragileEntries(otherOwnerId, fixtureNow)).toEqual(
            [],
          );
          expect(
            yield* store.activityBetween(fixtureOwnerId, start, end),
          ).toEqual({ answers: 2, cards: 1 });
          expect(
            yield* store.activityBetween(otherOwnerId, start, end),
          ).toEqual({ answers: 0, cards: 0 });
          expect(
            yield* store.practicedDays(fixtureOwnerId, start, 'UTC'),
          ).toHaveLength(1);
          expect(
            yield* store.practicedDays(otherOwnerId, start, 'UTC'),
          ).toEqual([]);
        }).pipe(
          Effect.provide(
            DashboardStore.live.pipe(Layer.provide(databaseLayer)),
          ),
          Effect.provide(databaseLayer),
        );
      }),
    );
  });
});
