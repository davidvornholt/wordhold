import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PgClient } from '@effect/sql-pg';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { test as base, expect, type Page } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect, Layer, Redacted } from 'effect';
import type { SampleCourse } from '../src/features/sample-data/content/sample-models';
import { writeSampleCourse } from '../src/features/sample-data/services/sample-course-writer';
import { codeDigest, newAccessCode } from '../src/shared/auth/code-secrets';
import {
  browserAdministratorGithubId,
  browserBaseUrl,
  browserDatabaseUrlFile,
  browserTimeZone,
} from './server-address';

export type Person = {
  readonly name?: string;
  readonly admin?: boolean;
  readonly courses?: ReadonlyArray<SampleCourse>;
};

export type Member = {
  readonly userId: string;
  readonly name: string;
};

export type DatabaseRunner = <A, E>(
  effect: Effect.Effect<A, E, Database>,
) => Promise<A>;

type JourneyFixtures = {
  // Writes a person with their courses into the database and signs them in
  // through the invitation link and a passkey, as a new member would.
  readonly signUp: (person?: Person) => Promise<Member>;
};

type WorkerFixtures = {
  // Runs statements on the database that the server under test uses, for
  // records that no sample course holds.
  readonly database: DatabaseRunner;
};

const toSnakeCase = (name: string): string =>
  name.replaceAll(/[A-Z]/gu, (character) => `_${character.toLowerCase()}`);

// The browser keeps passkeys in a virtual authenticator that confirms every
// request at once, as a phone would after the person unlocks it.
export const addPasskeyDevice = async (page: Page) => {
  const session = await page.context().newCDPSession(page);
  await session.send('WebAuthn.enable');
  const { authenticatorId } = await session.send(
    'WebAuthn.addVirtualAuthenticator',
    {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    },
  );
  return { send: session.send.bind(session), authenticatorId };
};

type PasskeyDevice = Awaited<ReturnType<typeof addPasskeyDevice>>;

// A passkey whose private key the test holds, for the administrator, who
// signs in with GitHub and never receives an invitation code. The public key
// is stored as Better Auth stores it: a COSE key, base64-encoded.
type SeededPasskey = {
  readonly credentialId: string;
  readonly privateKey: string;
  readonly publicKey: string;
};

const coseBytes = (bytes: Buffer) =>
  Buffer.concat([Buffer.from([0x58, bytes.length]), bytes]);

const newPasskey = (): SeededPasskey => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
  });
  const { x = '', y = '' } = publicKey.export({ format: 'jwk' });
  // {1: 2 (EC2), 3: -7 (ES256), -1: 1 (P-256), -2: x, -3: y}
  const cose = Buffer.concat([
    Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21]),
    coseBytes(Buffer.from(x, 'base64url')),
    Buffer.from([0x22]),
    coseBytes(Buffer.from(y, 'base64url')),
  ]);
  return {
    credentialId: randomBytes(16).toString('base64url'),
    privateKey: privateKey
      .export({ format: 'der', type: 'pkcs8' })
      .toString('base64'),
    publicKey: cose.toString('base64'),
  };
};

const writeAccess = (
  userId: string,
  now: Date,
  access: { readonly code: string } | { readonly passkey: SeededPasskey },
) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    if ('code' in access) {
      const digest = yield* Effect.promise(() => codeDigest(access.code));
      yield* sql`insert into access_codes (digest, user_id, kind, expires_at)
        values (${digest}, ${userId}, 'invitation', now() + interval '1 hour')`;
      return;
    }
    // The administrator is whoever holds the one allowed GitHub account, so
    // a new administrator takes it over and the previous one loses access.
    // Journeys that sign in as the administrator therefore run one after
    // another, in one file.
    yield* sql`insert into account
        (id, account_id, provider_id, user_id, created_at, updated_at)
      values (${crypto.randomUUID()}, ${browserAdministratorGithubId},
        'github', ${userId}, ${now}, ${now})
      on conflict (provider_id, account_id)
        do update set user_id = excluded.user_id`;
    yield* sql`insert into passkey (id, name, public_key, user_id,
        credential_id, counter, device_type, backed_up, created_at)
      values (${crypto.randomUUID()}, 'Laptop', ${access.passkey.publicKey},
        ${userId}, ${access.passkey.credentialId}, 0, 'singleDevice', false,
        ${now})`;
  });

const writePerson = (
  person: Person,
  access: { readonly code: string } | { readonly passkey: SeededPasskey },
) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    // In one transaction: the server repairs the administrator on any
    // member's request when it finds the GitHub account and the admin flag
    // apart, which would fail other journeys' requests while a new
    // administrator is half written.
    return yield* sql.withTransaction(writeRecords(sql, person, access));
  });

const writeRecords = (
  sql: Database,
  person: Person,
  access: { readonly code: string } | { readonly passkey: SeededPasskey },
) =>
  Effect.gen(function* () {
    const userId = crypto.randomUUID();
    const name = person.name ?? 'Lena';
    const now = new Date();
    yield* sql`insert into "user" (id, name, email, created_at, updated_at)
      values (${userId}, ${name}, ${`${userId}@browser.test`}, ${now}, ${now})`;
    if (person.admin === true) {
      // The database holds one administrator (members_single_admin).
      yield* sql`update members set admin = false where admin`;
    }
    yield* sql`insert into members (user_id, name, admin, enabled, created_at)
      values (${userId}, ${name}, ${person.admin ?? false}, true, ${now})`;
    yield* writeAccess(userId, now, access);
    for (const [index, course] of (person.courses ?? []).entries()) {
      yield* writeSampleCourse(sql, {
        ownerId: userId,
        course,
        // A minute apart, so the dashboard lists courses in the given order.
        createdAt: new Date(now.getTime() - (60 - index) * 60_000),
        clock: { now, timeZone: browserTimeZone },
      });
    }
    return { userId, name };
  });

// The administrator signs in with the button on the start page and a passkey
// already on the device.
const signInAsAdministrator = async (
  page: Page,
  database: DatabaseRunner,
  device: PasskeyDevice,
  person: Person,
): Promise<Member> => {
  const passkey = newPasskey();
  const member = await database(writePerson(person, { passkey }));
  await device.send('WebAuthn.addCredential', {
    authenticatorId: device.authenticatorId,
    credential: {
      credentialId: Buffer.from(passkey.credentialId, 'base64url').toString(
        'base64',
      ),
      isResidentCredential: true,
      rpId: new URL(browserBaseUrl).hostname,
      privateKey: passkey.privateKey,
      userHandle: Buffer.from(member.userId).toString('base64'),
      signCount: 0,
    },
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Mit Passkey anmelden' }).click();
  return member;
};

// Everyone else follows the link of their invitation and saves a passkey.
const join = async (
  page: Page,
  database: DatabaseRunner,
  person: Person,
): Promise<Member> => {
  const code = newAccessCode();
  const member = await database(writePerson(person, { code }));
  await page.goto(`/join#${code}`);
  await expect(page.getByRole('textbox')).toHaveValue(code);
  await page.getByRole('button', { name: 'Passkey speichern' }).click();
  await expect(page).toHaveURL('/');
  return member;
};

export const test = base.extend<JourneyFixtures, WorkerFixtures>({
  // Better Auth limits requests per client address. Behind the app's proxy
  // every person has an address of their own, so each test takes one rather
  // than sharing one limit with every other test of the run.
  extraHTTPHeaders: async ({ extraHTTPHeaders }, use) => {
    const octets = crypto.getRandomValues(new Uint8Array(3));
    await use({
      ...extraHTTPHeaders,
      'x-forwarded-for': `10.${octets.join('.')}`,
    });
  },
  database: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads a fixture's dependencies from its first parameter, so one without any destructures nothing.
    async ({}, use) => {
      const url = await readFile(browserDatabaseUrlFile, 'utf8');
      const layer = PgClient.layer({
        url: Redacted.make(url),
        maxConnections: 2,
        transformQueryNames: toSnakeCase,
      });
      await Effect.runPromise(
        Effect.scoped(
          Effect.gen(function* () {
            const context = yield* Layer.build(layer);
            yield* Effect.promise(() =>
              use((effect) =>
                Effect.runPromise(Effect.provide(effect, context)),
              ),
            );
          }),
        ),
      );
    },
    { scope: 'worker' },
  ],
  signUp: async ({ page, database }, use) => {
    await use(async (person = {}) => {
      const device = await addPasskeyDevice(page);
      const member =
        person.admin === true
          ? await signInAsAdministrator(page, database, device, person)
          : await join(page, database, person);
      await expect(
        page.getByText(`Angemeldet als ${member.name}`),
      ).toBeVisible();
      return member;
    });
  },
});
