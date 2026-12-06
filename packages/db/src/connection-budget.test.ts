import { expect, it } from 'bun:test';
import { ConfigProvider, Effect, Layer, ManagedRuntime } from 'effect';
import postgres from 'postgres';
import { Database, PgLive } from './client';
import { drizzlePoolSize, effectPoolSize } from './connection-budget';
import { makePostgresConnection } from './postgres-connection';
import { withTestDatabase } from './testing/postgres-test-database';

// The CONNECTION LIMIT of the app's role in a pull request preview's database
// (personal-infra, infra/modules/pr-previews/default.nix), the smallest limit
// any environment sets.
const previewRoleConnectionLimit = 8;
// A redeploy migrates and seeds, each over one connection, while the previous
// server still holds its pools.
const redeployConnections = 2;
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
const saturateEffectPool = Effect.gen(function* () {
  const sql = yield* Database;
  return yield* Effect.all(
    repeat(effectPoolSize + 1, () => sql.unsafe(sleep)),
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
  'keeps a saturated server and a redeploy within the preview role connection limit',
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
          const drizzlePool = makePostgresConnection(roleUrl.href);
          const redeploy = repeat(redeployConnections, () =>
            postgres(roleUrl.href, { max: 1 }),
          );
          try {
            let loading = true;
            const load = Promise.all([
              ...runtimes.map((runtime) =>
                runtime.runPromise(saturateEffectPool),
              ),
              ...repeat(drizzlePoolSize + 1, () => drizzlePool.unsafe(sleep)),
              ...redeploy.map((connection) => connection.unsafe(sleep)),
            ]).finally(() => {
              loading = false;
            });
            const peak = await peakConnections(admin, role, () => loading);
            await load;
            // Fewer would mean a pool never filled, so the load proved
            // nothing about the limit.
            expect(peak).toBe(
              effectPoolSize + drizzlePoolSize + redeployConnections,
            );
            expect(peak).toBeLessThanOrEqual(previewRoleConnectionLimit);
          } finally {
            await Promise.all([
              ...runtimes.map((runtime) => runtime.dispose()),
              drizzlePool.end(),
              ...redeploy.map((connection) => connection.end()),
            ]);
            await admin.unsafe(`drop role ${role}`);
            await admin.end();
          }
        }),
      ),
    ),
  testTimeoutMilliseconds,
);
