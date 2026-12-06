import { PgClient } from '@effect/sql-pg';
import { Config, Effect, Layer, Option, Semaphore } from 'effect';
import { SqlClient } from 'effect/sql';
import { effectPoolSize, separatePoolSize } from './connection-budget';

// Application services depend on this service through @wordhold/db instead of
// reaching through the package boundary to effect/sql.
export const Database = SqlClient.SqlClient;
export type Database = SqlClient.SqlClient;

const toSnakeCase = (name: string): string =>
  name.replaceAll(/[A-Z]/gu, (character) => `_${character.toLowerCase()}`);

const poolConfig = (maxConnections: number) => ({
  url: Config.Redacted('DATABASE_URL'),
  maxConnections: Config.succeed(maxConnections),
  transformQueryNames: Config.succeed(toSnakeCase),
});

// A transaction keeps its connection until it ends, and some wait for a model
// to answer while they hold one. One fewer may run at once than the
// application pool has connections, so a statement outside a transaction,
// such as the health check, always finds a connection. A transaction waiting
// for a permit holds no connection yet.
const transactionPermits = Semaphore.makeUnsafe(effectPoolSize - 1);

// Changes the client in place instead of wrapping it, because the client
// hands itself out again: `safe` is the same object and `withoutTransforms()`
// copies its properties.
const gateTransactions = <Client extends SqlClient.SqlClient>(
  client: Client,
): Client => {
  const { transactionService, withTransaction } = client;
  return Object.assign(client, {
    withTransaction: <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      Effect.flatMap(Effect.serviceOption(transactionService), (open) =>
        // A transaction inside another runs on the outer one's connection.
        // It takes no permit, because the outer one holds one, and waiting
        // for another could wait on the outer transaction itself.
        Option.isSome(open)
          ? withTransaction(effect)
          : transactionPermits.withPermit(withTransaction(effect)),
      ),
  });
};

const applicationClient = PgClient.layerFrom(
  Config.unwrap(poolConfig(effectPoolSize)).pipe(
    Effect.flatMap(PgClient.make),
    Effect.map(gateTransactions),
  ),
);

const separateClient = PgClient.layerConfig(poolConfig(separatePoolSize));

// The server builds a runtime per feature, and a plain client layer would
// open one pool for each of them. Building through a memo map kept for the
// whole process hands every runtime the same client, which closes with the
// last scope that uses it. `Layer.fresh` around such a layer changes nothing.
const sharedByProcess = <A, E>(client: Layer.Layer<A, E>) => {
  const processClients = Layer.makeMemoMapUnsafe();
  return Layer.fromBuild((_memoMap, scope) =>
    Layer.buildWithMemoMap(client, processClients, scope),
  );
};

// The application's client.
export const PgLive = sharedByProcess(applicationClient);

// A second client with a connection of its own, for statements that must
// commit whatever becomes of the application transaction around them. Effect
// keys an open transaction by client, so a statement on this client never
// joins a transaction of `PgLive`.
export const PgSeparateLive = sharedByProcess(separateClient);
