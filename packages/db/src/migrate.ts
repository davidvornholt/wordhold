import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { Effect, Schema } from 'effect';
import { makeDrizzle } from './drizzle';

export const migrationsFolder = `${import.meta.dir}/../drizzle`;

export class DatabaseMigrationError extends Schema.TaggedError<DatabaseMigrationError>()(
  'DatabaseMigrationError',
  { message: Schema.String },
) {}

const migrationError = () =>
  new DatabaseMigrationError({
    message: 'Could not apply the Wordhold database migrations.',
  });

export const migrateDatabase = (url: string) =>
  Effect.acquireUseRelease(
    Effect.try({
      try: () => makeDrizzle(url),
      catch: migrationError,
    }),
    (database) =>
      Effect.tryPromise({
        try: () => migrate(database, { migrationsFolder }),
        catch: migrationError,
      }),
    (database) => Effect.promise(() => database.$client.end()),
  );
