import { expect, it } from 'bun:test';
import process from 'node:process';
import {
  testTimeZone,
  withTestDatabase,
} from '@wordhold/db/testing/postgres-test-database';
import { spawn } from 'bun';
import { Effect } from 'effect';

const integrationTimeoutMs = 30_000;

// Runs a check from scripts/ in a process of its own, which keeps the
// production auth and database singletons, and the provider transport
// fixture, out of other tests' global fetch and environment state.
const runCheck = async (script: string, env: Record<string, string>) => {
  const child = spawn([process.execPath, `scripts/${script}`], {
    cwd: `${import.meta.dir}/../../..`,
    env: { NODE_ENV: 'test', ...env },
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const [stdout, stderr, exit] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { exit, diagnostics: exit === 0 ? '' : stdout + stderr };
};

const serverEnvironment = (databaseUrl: string) => ({
  DATABASE_URL: databaseUrl,
  WORDHOLD_PUBLIC_URL: 'http://localhost:3199',
  WORDHOLD_OWNER_TIME_ZONE: testTimeZone,
  AUTH_SECRET: 'public-auth-fixture-secret-32-characters',
  GITHUB_CLIENT_ID: 'fixture-client',
  GITHUB_CLIENT_SECRET: 'fixture-client-secret',
  GITHUB_ALLOWED_USER_ID: '123',
});

it(
  'serves real GitHub callbacks and sessions',
  async () => {
    await Effect.runPromise(
      withTestDatabase((database) =>
        Effect.tryPromise(async () => {
          expect(
            await runCheck('oauth-check.ts', serverEnvironment(database.url)),
          ).toEqual({ exit: 0, diagnostics: '' });
        }),
      ),
    );
  },
  integrationTimeoutMs,
);

it(
  'answers a query outside a transaction while access transactions wait their turn',
  async () => {
    await Effect.runPromise(
      withTestDatabase((database) =>
        Effect.tryPromise(async () => {
          expect(
            await runCheck('access-transaction-check.ts', {
              DATABASE_URL: database.url,
            }),
          ).toEqual({ exit: 0, diagnostics: '' });
        }),
      ),
    );
  },
  integrationTimeoutMs,
);

it(
  'answers every API request without a session with 401',
  async () => {
    await Effect.runPromise(
      withTestDatabase((database) =>
        Effect.tryPromise(async () => {
          expect(
            await runCheck('api-session-check.ts', {
              ...serverEnvironment(database.url),
              // The routes read these before they check the session, but
              // call no provider.
              AWS_REGION: 'eu-central-1',
              AWS_ACCESS_KEY_ID: 'fixture-id',
              AWS_SECRET_ACCESS_KEY: 'fixture-secret',
              ANTHROPIC_API_KEY: 'fixture-key',
            }),
          ).toEqual({ exit: 0, diagnostics: '' });
        }),
      ),
    );
  },
  integrationTimeoutMs,
);
