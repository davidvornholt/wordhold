import { expect, it } from 'bun:test';
import { Database } from '@wordhold/db/client';
import {
  testDatabaseLayer,
  withMigratedTestDatabase,
  withTestDatabase,
} from '@wordhold/db/testing/postgres-test-database';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { Effect } from 'effect';
import {
  DatabaseMigrationError,
  migrateDatabase,
  migrationsFolder,
} from './migrate';

const migrationCount = readMigrationFiles({ migrationsFolder }).length;
// This test runs the migrations itself, which takes several seconds on a
// cold hosted runner. Every other test clones the migrated template.
const migrationTimeoutMs = 15_000;

const getMigrationError = (url: string) =>
  Effect.runPromise(migrateDatabase(url).pipe(Effect.flip));

const countAppliedMigrations = Effect.gen(function* () {
  const sql = yield* Database;
  const rows = yield* sql<{ readonly count: number }>`
    select count(*)::int as count from drizzle.__drizzle_migrations
  `;
  return rows[0]?.count ?? 0;
});

it(
  'applies every migration to an empty database',
  async () => {
    const applied = await Effect.runPromise(
      withTestDatabase((database) =>
        Effect.gen(function* () {
          yield* migrateDatabase(database.url);
          return yield* countAppliedMigrations;
        }).pipe(Effect.provide(testDatabaseLayer(database.url))),
      ),
    );

    expect(applied).toBe(migrationCount);
  },
  migrationTimeoutMs,
);

it('requires course owners and books and validates page positions', async () => {
  await Effect.runPromise(
    withMigratedTestDatabase((database) =>
      Effect.gen(function* () {
        const sql = yield* Database;
        const columns = yield* sql`
          select table_name, column_name from information_schema.columns
          where table_schema = 'public' and is_nullable = 'NO'
            and (table_name, column_name) in (
              ('courses', 'owner_id'), ('units', 'book_id'), ('entries', 'book_id')
            )
        `;
        expect(columns).toHaveLength(3);
        const constraints = yield* sql`
          select 1 from pg_constraint
          where conrelid = 'pages'::regclass
            and conname = 'pages_import_position_within_expected_count'
            and convalidated
        `;
        expect(constraints).toHaveLength(1);
      }).pipe(Effect.provide(testDatabaseLayer(database.url))),
    ),
  );
});

it('reports a malformed database URL as a typed migration error', async () => {
  const error = await getMigrationError('not a database URL');

  expect(error).toBeInstanceOf(DatabaseMigrationError);
  expect(error).toEqual(
    expect.objectContaining({
      _tag: 'DatabaseMigrationError',
      message: 'Could not apply the Wordhold database migrations.',
    }),
  );
});

it('reports an unreachable database as a typed migration error', async () => {
  const error = await getMigrationError(
    'postgres://postgres:postgres@127.0.0.1:1/wordhold?connect_timeout=1',
  );

  expect(error).toBeInstanceOf(DatabaseMigrationError);
  expect(error).toEqual(
    expect.objectContaining({
      _tag: 'DatabaseMigrationError',
      message: 'Could not apply the Wordhold database migrations.',
    }),
  );
});
