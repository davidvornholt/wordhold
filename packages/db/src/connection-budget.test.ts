import { expect, it } from 'bun:test';
import { ConfigProvider, Effect, Layer, ManagedRuntime } from 'effect';
import postgres from 'postgres';
import { Database, PgLive, PgSeparateLive } from './client';
import {
  drizzlePoolSize,
  effectPoolSize,
  separatePoolSize,
} from './connection-budget';
import { makePostgresConnection } from './postgres-connection';
import { withTestDatabase } from './testing/postgres-test-database';

// The CONNECTION LIMIT of the app's role in a pull request preview's database
// (personal-infra, infra/modules/pr-previews/default.nix), the smallest limit
// any environment sets.
const previewRoleConnectionLimit = 8;
// Enough runtimes to pass the limit if each opened a pool of its own, as the
// server's runtimes did before they shared one.
const runtimeCount = 3;
const sleep = 'select pg_sleep(0.3)';
const pollMilliseconds = 20;
const testTimeoutMilliseconds = 30_000;

const repeat = <A>(count: number, make: () => A) =>
  Array.from({ length: count }, make);

// One query more than the pool holds, so the pool opens every connection it
// may and the extra query waits for one.
const saturate = (poolSize: number) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    return yield* Effect.all(
      repeat(poolSize + 1, () => sql.unsafe(sleep)),
      { concurrency: 'unbounded' },
    );
  });

// The most connections the role held at once while the load ran.
const peakConnections = async (
  admin: postgres.Sql,
  role: string,
  isLoading: () => boolean,
  peak = 0,
): Promise<number> => {
  if (!isLoading()) {
    return peak;
  }
  const [{ open }] = await admin<[{ readonly open: number }]>`
    select count(*)::int as open from pg_stat_activity where usename = ${role}
  `;
  await globalThis.Bun.sleep(pollMilliseconds);
  return peakConnections(admin, role, isLoading, Math.max(peak, open));
};

it(
  'keeps a saturated server within the preview role connection limit',
  () =>
    Effect.runPromise(
      withTestDatabase(({ rootUrl, url }) =>
        Effect.promise(async () => {
          const admin = postgres(rootUrl, { max: 1 });
          // Both come from random UUIDs, so they need no escaping.
          const role = `wordhold_limit_${crypto.randomUUID().replaceAll('-', '')}`;
          const password = crypto.randomUUID();
          await admin.unsafe(
            `create role ${role} login password '${password}' connection limit ${previewRoleConnectionLimit}`,
          );
          const roleUrl = new URL(url);
          roleUrl.username = role;
          roleUrl.password = password;
          const asRole = ConfigProvider.layer(
            ConfigProvider.fromUnknown({
              // biome-ignore lint/style/useNamingConvention: Environment variable name.
              DATABASE_URL: roleUrl.href,
            }),
          );
          const runtimes = repeat(runtimeCount, () =>
            ManagedRuntime.make(PgLive.pipe(Layer.provide(asRole))),
          );
          const separateRuntimes = repeat(runtimeCount, () =>
            ManagedRuntime.make(PgSeparateLive.pipe(Layer.provide(asRole))),
          );
          const drizzlePool = makePostgresConnection(roleUrl.href);
          try {
            let loading = true;
            const load = Promise.all([
              ...runtimes.map((runtime) =>
                runtime.runPromise(saturate(effectPoolSize)),
              ),
              ...separateRuntimes.map((runtime) =>
                runtime.runPromise(saturate(separatePoolSize)),
              ),
              ...repeat(drizzlePoolSize + 1, () => drizzlePool.unsafe(sleep)),
            ]).finally(() => {
              loading = false;
            });
            // Awaited together, so a failing load is caught while the
            // sampler still runs and the cleanup below happens.
            const [peak] = await Promise.all([
              peakConnections(admin, role, () => loading),
              load,
            ]);
            // Fewer would mean a pool never filled, so the load proved
            // nothing about the limit.
            expect(peak).toBe(
              effectPoolSize + separatePoolSize + drizzlePoolSize,
            );
            // The spare connection of the budget is not for a pool to take.
            expect(peak).toBeLessThan(previewRoleConnectionLimit);
          } finally {
            await Promise.all([
              ...runtimes.map((runtime) => runtime.dispose()),
              ...separateRuntimes.map((runtime) => runtime.dispose()),
              drizzlePool.end(),
            ]);
            await admin.unsafe(`drop role ${role}`);
            await admin.end();
          }
        }),
      ),
    ),
  testTimeoutMilliseconds,
);
