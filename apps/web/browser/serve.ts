import { rmSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import process from 'node:process';
import { serveOnFreshDatabase } from '@davidvornholt/browser-testing/fresh-database';
import { migrateDatabase } from '@wordhold/db/migrate';
import { Effect } from 'effect';
import { startFakeProviders, startFakeSpeech } from './fake-providers/server';
import {
  browserAdministratorGithubId,
  browserBaseUrl,
  browserDatabaseUrlFile,
  browserDataDir,
  browserPort,
  browserRunDir,
  browserTimeZone,
  fakeProvidersUrl,
  fakeSpeechUrl,
} from './server-address';

// The production build on a database of its own. The journeys write the people
// and courses they start from into that database, so they learn its URL, and
// the data directory, from server-address.ts. Sign-in uses passkeys; GitHub is
// never reached, so its settings are placeholders. The AI and speech
// providers are fakes that the journeys script.
startFakeProviders();
startFakeSpeech();
// Only this run reads the folder, since the file in it holds the database
// URL with its password. A folder that already exists is not this run's, so
// it stops the run rather than being removed at the end.
await mkdir(browserRunDir, { mode: 0o700 });
process.once('exit', () =>
  rmSync(browserRunDir, { recursive: true, force: true }),
);
await mkdir(browserDataDir);

await serveOnFreshDatabase({
  databasePrefix: 'wordhold_browser',
  prepare: async (databaseUrl) => {
    await Effect.runPromise(
      migrateDatabase({ url: databaseUrl, timeZone: browserTimeZone }),
    );
    await writeFile(browserDatabaseUrlFile, databaseUrl, { mode: 0o600 });
  },
  command: ['bun', '.output/server/index.mjs'],
  environment: {
    HOST: '127.0.0.1',
    PORT: String(browserPort),
    NODE_ENV: 'production',
    WORDHOLD_PUBLIC_URL: browserBaseUrl,
    WORDHOLD_OWNER_TIME_ZONE: browserTimeZone,
    WORDHOLD_DATA_DIR: browserDataDir,
    AUTH_SECRET: 'browser-suite-secret-that-signs-test-sessions-only',
    GITHUB_CLIENT_ID: 'placeholder',
    GITHUB_CLIENT_SECRET: 'placeholder',
    GITHUB_ALLOWED_USER_ID: browserAdministratorGithubId,
    // The AI and speech providers are the fakes, locally as in CI.
    ANTHROPIC_API_KEY: 'browser-suite-fake-key',
    ANTHROPIC_BASE_URL: `${fakeProvidersUrl}/anthropic/v1`,
    AWS_REGION: 'eu-central-1',
    AWS_ACCESS_KEY_ID: 'browser-suite-fake-key',
    AWS_SECRET_ACCESS_KEY: 'browser-suite-fake-key',
    AWS_ENDPOINT_URL: fakeSpeechUrl,
  },
});
