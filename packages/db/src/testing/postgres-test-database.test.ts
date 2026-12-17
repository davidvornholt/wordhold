import { expect, it } from 'bun:test';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { Config, ConfigProvider, Effect } from 'effect';
import postgres from 'postgres';
import { migrationsFolder } from '../migrate';
import {
  prepareMigratedTestDatabases,
  withMigratedTestDatabase,
  withTestDatabase,
} from './postgres-test-database';

it('gives each test its own database with every migration applied', async () => {
  const databases = await Effect.runPromise(
    Effect.all(
      ['Englisch', 'Spanisch'].map((courseName) =>
        withMigratedTestDatabase((database) =>
          Effect.promise(async () => {
            const sql = postgres(database.url, { max: 1 });
            try {
              await sql`
                insert into "user" (id, name, email)
                values ('owner', 'Owner', 'owner@example.com')
              `;
              await sql`
                insert into courses (owner_id, name, target_language)
                values ('owner', ${courseName}, 'en')
              `;
              const migrations = await sql<Array<{ readonly count: number }>>`
                select count(*)::int as count from drizzle.__drizzle_migrations
              `;
              const courses = await sql<Array<{ readonly name: string }>>`
                select name from courses
              `;
              return {
                migrations: migrations[0]?.count,
                courses: courses.map((course) => course.name),
              };
            } finally {
              await sql.end();
            }
          }),
        ),
      ),
      { concurrency: 'unbounded' },
    ),
  );

  const migrations = readMigrationFiles({ migrationsFolder }).length;
  expect(databases).toEqual([
    { migrations, courses: ['Englisch'] },
    { migrations, courses: ['Spanisch'] },
  ]);
});

it('closes the allocation connection when PostgreSQL rejects database creation', async () => {
  const rootUrl = await Effect.runPromise(Config.String('DATABASE_URL'));
  const applicationName = `wordhold_alloc_${crypto.randomUUID()}`;
  const readOnlyUrl = new URL(rootUrl);
  readOnlyUrl.searchParams.set('application_name', applicationName);
  readOnlyUrl.searchParams.set(
    'options',
    '-c default_transaction_read_only=on',
  );
  const admin = postgres(rootUrl, { max: 1 });

  try {
    const error = await Effect.runPromise(
      withTestDatabase(() => Effect.void).pipe(
        Effect.provide(
          ConfigProvider.layer(
            ConfigProvider.fromUnknown({
              // biome-ignore lint/style/useNamingConvention: Environment variable name.
              DATABASE_URL: readOnlyUrl.toString(),
            }),
          ),
        ),
        Effect.flip,
      ),
    );
    expect(error.message).toBe('Could not create an isolated test database.');
    expect(error.cause).toMatchObject({ code: '25006' });
    const connections = await admin`
      select pid from pg_stat_activity
      where application_name = ${applicationName}
    `;
    expect(connections).toHaveLength(0);
  } finally {
    // Also clean up the original leak when this regression test fails.
    await admin`
      select pg_terminate_backend(pid) from pg_stat_activity
      where application_name = ${applicationName}
    `;
    await admin.end();
  }
});

it('scopes template working names to the connected root database', async () => {
  const rootUrl = await Effect.runPromise(Config.String('DATABASE_URL'));
  const admin = postgres(rootUrl, { max: 1 });
  try {
    await Effect.runPromise(
      Effect.all(
        [0, 1].map(() =>
          withTestDatabase((database) =>
            Effect.promise(async () => {
              const [{ oid }] = await admin<[{ readonly oid: string }]>`
                select oid::text from pg_database where datname = ${database.name}
              `;
              const readOnlyUrl = new URL(database.url);
              readOnlyUrl.searchParams.set(
                'options',
                '-c default_transaction_read_only=on',
              );
              // Reject the first build statement to observe its working name
              // without replaying migrations or leaving a template behind.
              const error = await Effect.runPromise(
                prepareMigratedTestDatabases.pipe(
                  Effect.provide(
                    ConfigProvider.layer(
                      ConfigProvider.fromUnknown({
                        // biome-ignore lint/style/useNamingConvention: Environment variable name.
                        DATABASE_URL: readOnlyUrl.toString(),
                      }),
                    ),
                  ),
                  Effect.flip,
                ),
              );
              expect(error.message).toBe(
                'Could not remove an abandoned test template build.',
              );
              expect(error.cause).toMatchObject({
                code: '25006',
                query: expect.stringContaining(`_${oid}_building"`),
              });
            }),
          ),
        ),
        { concurrency: 'unbounded' },
      ),
    );
  } finally {
    await admin.end();
  }
});
