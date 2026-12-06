import { expect, it } from 'bun:test';
import { PgClient } from '@effect/sql-pg';
import {
  ConfigProvider,
  Context,
  Deferred,
  Effect,
  Fiber,
  Layer,
  Option,
  Queue,
} from 'effect';
import { Database, PgLive, PgSeparateLive } from './client';
import { effectPoolSize } from './connection-budget';
import { withTestDatabase } from './testing/postgres-test-database';

const testTimeoutMilliseconds = 30_000;
// How long a step that should take milliseconds may take before it counts as
// stuck.
const patience = '5 seconds';

// Runs `work` on the application client of a temporary database.
const onTestDatabase = <A, E>(
  work: Effect.Effect<A, E, Database | PgClient.PgClient>,
) =>
  Effect.runPromise(
    withTestDatabase(({ url }) =>
      work.pipe(
        Effect.provide(PgLive),
        Effect.provide(
          ConfigProvider.layer(
            ConfigProvider.fromUnknown({
              // biome-ignore lint/style/useNamingConvention: Environment variable name.
              DATABASE_URL: url,
            }),
          ),
        ),
      ),
    ),
  );

it(
  'keeps a statement on the separate client after the application transaction rolls back',
  () =>
    onTestDatabase(
      Effect.gen(function* () {
        const sql = yield* Database;
        const separate = Context.get(
          yield* Layer.build(PgSeparateLive),
          Database,
        );
        yield* sql`create table notes (text text not null)`;

        const failure = yield* Effect.flip(
          sql.withTransaction(
            Effect.gen(function* () {
              yield* sql`insert into notes (text) values ('application')`;
              yield* separate`insert into notes (text) values ('separate')`;
              return yield* Effect.fail('rolled back');
            }),
          ),
        );

        expect(failure).toBe('rolled back');
        expect(yield* sql`select text from notes`).toEqual([
          { text: 'separate' },
        ]);
      }).pipe(Effect.scoped),
    ),
  testTimeoutMilliseconds,
);

it(
  'leaves a connection for plain statements while transactions wait',
  () =>
    onTestDatabase(
      Effect.gen(function* () {
        const sql = yield* Database;
        // Both tags hand out the one client, so both are gated.
        expect(sql).toBe(yield* PgClient.PgClient);
        const gate = yield* Deferred.make<void>();
        const begun = yield* Queue.unbounded<void>();
        // As many transactions as the pool has connections. Each runs a
        // transaction inside itself, which has to take no permit, and then
        // waits for the gate with its connection. The fibers end with this
        // test's scope, so a failing run gives its connections back before
        // the client closes.
        const transactions = yield* Effect.forkScoped(
          Effect.all(
            Array.from({ length: effectPoolSize }, () =>
              sql.withTransaction(
                sql
                  .withTransaction(sql`select 1`)
                  .pipe(
                    Effect.andThen(Queue.offer(begun, undefined)),
                    Effect.andThen(Deferred.await(gate)),
                  ),
              ),
            ),
            { concurrency: 'unbounded' },
          ),
        );
        // Every transaction asked for its permit and connection when it was
        // forked, so by now each one that can get a connection has one.
        yield* Queue.takeN(begun, effectPoolSize - 1).pipe(
          Effect.timeout(patience),
        );

        // Forked, so a statement that finds no connection finishes after the
        // gate opens and the test fails instead of hanging.
        const plain =
          yield* Effect.forkScoped(
            sql<{ readonly one: number }>`select 1 as one`,
          );
        const answeredBehindGate = yield* Fiber.join(plain).pipe(
          Effect.timeoutOption(patience),
        );
        const begunBehindGate = yield* Queue.size(begun);

        yield* Deferred.succeed(gate, undefined);
        expect(yield* Fiber.join(transactions)).toHaveLength(effectPoolSize);
        expect(answeredBehindGate).toEqual(Option.some([{ one: 1 }]));
        expect(begunBehindGate).toBe(0);
      }).pipe(Effect.scoped),
    ),
  testTimeoutMilliseconds,
);

it(
  'lets a transaction that a commit starts run while every permit is taken',
  () =>
    onTestDatabase(
      Effect.gen(function* () {
        const sql = yield* Database;
        const gate = yield* Deferred.make<void>();
        const begun = yield* Queue.unbounded<void>();
        const followed = yield* Queue.unbounded<void>();
        // As many transactions as there are permits. Each registers a
        // transaction to run after its commit and then waits for the gate,
        // so all of them commit while the others still hold their permits.
        const transactions = yield* Effect.forkScoped(
          Effect.all(
            Array.from({ length: effectPoolSize - 1 }, () =>
              sql.withTransaction(
                sql
                  .afterCommit(
                    sql
                      .withTransaction(sql`select 1`)
                      .pipe(
                        Effect.orDie,
                        Effect.andThen(Queue.offer(followed, undefined)),
                        Effect.asVoid,
                      ),
                  )
                  .pipe(
                    Effect.andThen(Queue.offer(begun, undefined)),
                    Effect.andThen(Deferred.await(gate)),
                  ),
              ),
            ),
            { concurrency: 'unbounded' },
          ),
        );
        yield* Queue.takeN(begun, effectPoolSize - 1).pipe(
          Effect.timeout(patience),
        );

        yield* Deferred.succeed(gate, undefined);
        const finished = yield* Fiber.join(transactions).pipe(
          Effect.timeoutOption(patience),
        );

        expect(Option.isSome(finished)).toBe(true);
        expect(yield* Queue.size(followed)).toBe(effectPoolSize - 1);
      }).pipe(Effect.scoped),
    ),
  testTimeoutMilliseconds,
);
