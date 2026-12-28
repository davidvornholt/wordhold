import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { failOnPageErrors } from '@davidvornholt/browser-testing/page-errors';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports APIRequestContext through playwright/test, a chain Biome does not follow.
import { type APIRequestContext, expect, type Page } from '@playwright/test';
import {
  deviceClientId,
  deviceCodePath,
  deviceGrantType,
  deviceTokenPath,
} from '@wordhold/api/device-login';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { test } from './journey';
import { watchWayBack, wayBackTaken } from './way-back';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const startPage = /\/$/u;

// Chrome holds one built-in authenticator per browser, which the sign-up
// took, so a second passkey goes on a virtual security key.
const addSecurityKey = async (page: Page): Promise<void> => {
  const session = await page.context().newCDPSession(page);
  await session.send('WebAuthn.enable');
  await session.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'usb',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
};

test('a member adds a passkey, signs out and signs in again', async ({
  page,
  signUp,
}) => {
  await signUp({ name: 'Lena' });
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  await page.getByRole('link', { name: 'Passkeys' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Passkeys' }),
  ).toBeVisible();
  const passkeys = page.getByRole('list').filter({ hasText: 'Passkey vom' });
  await expect(passkeys.getByRole('listitem')).toHaveCount(1);
  // A security key beside the device the first passkey is on.
  await addSecurityKey(page);
  await page.getByRole('button', { name: 'Passkey hinzufügen' }).click();
  await expect(page.getByText('Passkey hinzugefügt.')).toBeVisible();
  await expect(passkeys.getByRole('listitem')).toHaveCount(2);
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  // Escape takes the way back of a page, but not with another key held.
  const back = page.getByRole('link', { name: 'Übersicht' });
  await expect(back).toHaveAttribute('aria-keyshortcuts', 'Escape');
  await watchWayBack(page);
  await page.keyboard.press('Shift+Escape');
  expect(await wayBackTaken(page)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(startPage);

  await page.getByRole('button', { name: 'Abmelden' }).click();
  const signIn = page.getByRole('button', { name: 'Mit Passkey anmelden' });
  await expect(signIn).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  // The scan finds a real violation, so an empty result above means
  // something: an image without a text alternative, only for this scan.
  await page.evaluate(() => {
    const image = document.createElement('img');
    image.id = 'unnamed-image';
    image.src =
      'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/%3E';
    document.querySelector('main')?.append(image);
  });
  expect(
    (await scanWcag22AaViolations(page)).map((violation) => violation.id),
  ).toContain('image-alt');
  await page.evaluate(() => document.querySelector('#unnamed-image')?.remove());

  // Someone without a passkey yet types the code from their invitation.
  await page
    .getByRole('link', {
      name: 'Einladung oder Wiederherstellungscode einlösen',
    })
    .click();
  const code = page.getByRole('textbox', {
    name: 'Einladungs- oder Wiederherstellungscode',
  });
  await expect(code).toHaveValue('');
  await expect(
    page.getByRole('button', { name: 'Passkey speichern' }),
  ).toBeDisabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await page.keyboard.press('Escape');
  await expect(signIn).toBeVisible();

  await signIn.click();
  await expect(page.getByText('Angemeldet als Lena')).toBeVisible();

  // A link that leads nowhere says so and leads back to the overview.
  const missing = await page.goto('/gibt-es-nicht');
  expect(missing?.status()).toBe(404);
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Diese Seite wurde nicht gefunden.',
    }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.getByRole('link', { name: 'Zur Übersicht' }).click();
  await expect(page.getByText('Angemeldet als Lena')).toBeVisible();

  // A page whose data cannot be loaded, as when the database is down.
  await page.route('**/_serverFn/**', (route) =>
    route.fulfill({ status: 500, body: 'Database unavailable' }),
  );
  await page.getByRole('link', { name: 'Passkeys' }).click();
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Wordhold konnte diese Seite nicht laden.',
    }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  // Once the data loads again, trying again shows the page.
  await page.unrouteAll();
  await page.getByRole('button', { name: 'Erneut versuchen' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Passkeys' }),
  ).toBeVisible();
  await page.goBack();
  await expect(page.getByText('Angemeldet als Lena')).toBeVisible();
  await expect(failOnPageErrors(page)).resolves.toBeUndefined();
});

type CommandLogin = {
  // What the command keeps to ask for its session.
  readonly deviceCode: string;
  // What the member sees in the terminal and confirms in the browser.
  readonly userCode: string;
};

// What `wordhold login` does: it asks for a code, prints a link with it,
// and asks for its session until the member has decided.
const startCommandLogin = async (
  request: APIRequestContext,
): Promise<CommandLogin> => {
  const response = await request.post(deviceCodePath, {
    data: {
      // biome-ignore lint/style/useNamingConvention: RFC 8628 names the device flow's fields in snake case.
      client_id: deviceClientId,
    },
  });
  expect(response.ok()).toBe(true);
  const issued = (await response.json()) as Record<string, unknown>;
  return {
    deviceCode: String(issued.device_code),
    userCode: String(issued.user_code),
  };
};

const pollCommandLogin = async (
  request: APIRequestContext,
  login: CommandLogin,
): Promise<Record<string, unknown>> =>
  (await (
    await request.post(deviceTokenPath, {
      data: {
        // biome-ignore lint/style/useNamingConvention: RFC 8628 names the device flow's fields in snake case.
        grant_type: deviceGrantType,
        // biome-ignore lint/style/useNamingConvention: RFC 8628 names the device flow's fields in snake case.
        device_code: login.deviceCode,
        // biome-ignore lint/style/useNamingConvention: RFC 8628 names the device flow's fields in snake case.
        client_id: deviceClientId,
      },
    })
  ).json()) as Record<string, unknown>;

test('a member signs the command line in with the code from the terminal', async ({
  page,
  request,
  signUp,
}) => {
  await signUp({ name: 'Lena' });

  // The code is typed by hand, as the terminal shows it.
  const approved = await startCommandLogin(request);
  await page.goto('/device');
  const typed = page.getByRole('textbox', { name: 'Code aus dem Terminal' });
  await expect(typed).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await typed.fill(` ${approved.userCode.toLowerCase()} `);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(
    page.getByText(approved.userCode, { exact: true }),
  ).toBeVisible();
  const approve = page.getByRole('button', { name: 'Anmeldung bestätigen' });
  await expect(approve).toBeEnabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await approve.click();
  await expect(page.getByRole('status')).toHaveText(
    'Der Befehl ist angemeldet. Du kannst diesen Tab schließen und zum Terminal zurückkehren.',
  );
  await expect(approve).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  // The command now has a session of its own and reads the member's data.
  const session = await pollCommandLogin(request, approved);
  expect(session.access_token).toEqual(expect.any(String));
  const me = await request.get('/api/cli/me', {
    headers: { authorization: `Bearer ${String(session.access_token)}` },
  });
  expect(await me.json()).toMatchObject({ name: 'Lena' });

  // A login the member did not start is denied from the link it printed.
  const denied = await startCommandLogin(request);
  await page.goto(`/device?user_code=${denied.userCode}`);
  await page.getByRole('button', { name: 'Ablehnen' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Du hast die Anmeldung abgelehnt. Der Befehl bleibt abgemeldet.',
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  expect(await pollCommandLogin(request, denied)).toMatchObject({
    error: 'access_denied',
  });

  // A code that was never issued, or has run out, asks for a new login.
  await page.goto('/device');
  await typed.fill('XXXXXXXX');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(
    page.getByText('Diesen Code gibt es nicht oder er ist abgelaufen.', {
      exact: false,
    }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
});
