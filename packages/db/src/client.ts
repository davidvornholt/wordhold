import { PgClient } from '@effect/sql-pg';
import { Config, Layer } from 'effect';
import { SqlClient } from 'effect/sql';
import { effectPoolSize } from './connection-budget';

// Application services depend on this service through @wordhold/db instead of
// reaching through the package boundary to effect/sql.
export const Database = SqlClient.SqlClient;
export type Database = SqlClient.SqlClient;

const toSnakeCase = (name: string): string =>
  name.replaceAll(/[A-Z]/gu, (character) => `_${character.toLowerCase()}`);

const pool = PgClient.layerConfig({
  url: Config.Redacted('DATABASE_URL'),
  maxConnections: Config.succeed(effectPoolSize),
  transformQueryNames: Config.succeed(toSnakeCase),
});

// The server builds a runtime per feature, and a plain pool layer would open
// one pool for each of them. Building through this process-wide memo map
// hands every runtime the same pool, which closes with the last scope that
// uses it.
const processPools = Layer.makeMemoMapUnsafe();

// The single Postgres layer shared by every Effect service that touches the
// database. DATABASE_URL is read through Config so the env boundary stays in
// one place.
export const PgLive = Layer.fromBuild((_memoMap, scope) =>
  Layer.buildWithMemoMap(pool, processPools, scope),
);
