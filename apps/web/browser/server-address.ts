import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';

// A port no dev server or other app's suite uses. WebAuthn takes a domain,
// not an IP address, as the passkeys' site.
export const browserPort = 3157;
export const browserBaseUrl = `http://localhost:${browserPort}`;
export const browserTimeZone = 'Europe/Berlin';
// The GitHub account the server allows as its administrator.
export const browserAdministratorGithubId = '0';

// The fake AI and speech providers that serve.ts runs beside the server.
export const fakeProvidersPort = 3158;
export const fakeProvidersUrl = `http://127.0.0.1:${fakeProvidersPort}`;
// Polly's fake, which speaks HTTP/2.
export const fakeSpeechPort = 3159;
export const fakeSpeechUrl = `http://127.0.0.1:${fakeSpeechPort}`;

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

// The run's own folder holds the server's data directory, with the page
// photos and audio it stores, and a file with the fresh database's URL, both
// for the journeys. The Playwright configuration names the run, and its
// server and test workers inherit the name, so suites run side by side never
// swap databases.
// The suite removes the folder when it ends, so a name that is not a UUID,
// which could point the folder elsewhere, stops the run.
const runVariable = 'WORDHOLD_BROWSER_RUN';
process.env[runVariable] ??= crypto.randomUUID();
const runName = process.env[runVariable];
if (!uuidPattern.test(runName)) {
  throw new Error(`${runVariable} must be a UUID.`);
}

export const browserRunDir = join(tmpdir(), `wordhold-browser-${runName}`);
export const browserDataDir = join(browserRunDir, 'data');
export const browserDatabaseUrlFile = join(browserRunDir, 'database-url');
