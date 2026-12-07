import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Locator and Page through playwright/test, a chain Biome does not follow.
import { expect, type Locator, type Page } from '@playwright/test';
import {
  type SampleCourse,
  word,
} from '../src/features/sample-data/content/sample-models';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { addPasskeyDevice, test } from './journey';
import {
  type PaidRequest,
  uniqueName,
  writeMember,
  writePaidRequests,
} from './people-records';
import { browserBaseUrl } from './server-address';

// There is one administrator at a time, and signing in as the administrator
// takes the role from whoever had it, so these journeys run one after
// another.
test.describe.configure({ mode: 'serial' });
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const recoveryNote = /Der neue Passkey ersetzt alle bisherigen/u;
const joinLink = new RegExp(`^${browserBaseUrl}/join#.{20,}$`, 'u');
// A cost with more than two places after the comma.
const fractionsOfACent = /,\d{3,}\s\$/u;

test('the administrator invites a person, who joins, and then manages the account', async ({
  page,
  browser,
  signUp,
}) => {
  const administrator = uniqueName('Robin');
  const emil = uniqueName('Emil');
  await signUp({ name: administrator, admin: true });
  await page.getByRole('link', { name: 'Personen' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Personen' }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  const row = (name: string) =>
    page.getByRole('listitem').filter({
      has: page.getByRole('heading', { level: 3, name, exact: true }),
    });
  // The administrator's own account is managed through GitHub.
  await expect(row(administrator)).toContainText('Administrator');
  await expect(row(administrator).getByRole('button')).toHaveCount(0);

  // The invitation's link is shown once, and the person waits for it.
  await page.getByRole('textbox', { name: 'Name' }).fill(emil);
  await page
    .getByRole('button', { name: 'Einladung erstellen', exact: true })
    .click();
  const invitation = page.getByRole('heading', {
    name: `Einladung für ${emil}`,
  });
  await expect(invitation).toBeFocused();
  const link = page.getByRole('textbox', { name: 'Link zum Einrichten' });
  await expect(link).toHaveValue(joinLink);
  await expect(row(emil).getByText('Wartet auf die Einrichtung')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  const sent = await link.inputValue();
  await page.getByRole('button', { name: 'Ausblenden' }).click();
  await expect(invitation).toHaveCount(0);

  // Emil opens the link on his own device and saves a passkey with it.
  const emilsBrowser = await browser.newContext({ reducedMotion: 'reduce' });
  const emilsPage = await emilsBrowser.newPage();
  await addPasskeyDevice(emilsPage);
  await emilsPage.goto(sent);
  await expect(
    emilsPage.getByRole('textbox', {
      name: 'Einladungs- oder Wiederherstellungscode',
    }),
  ).toHaveValue(sent.split('#')[1] ?? '');
  expect(await scanWcag22AaViolations(emilsPage)).toEqual([]);
  await expectControlEdgesAtThreeToOne(emilsPage);
  await emilsPage.getByRole('button', { name: 'Passkey speichern' }).click();
  await expect(emilsPage.getByText(`Angemeldet als ${emil}`)).toBeVisible();
  await page.reload();
  await expect(row(emil)).toContainText('Aktiv');

  // What is done to an account now and then is folded away under
  // "Verwalten".
  const recover = row(emil).getByRole('button', {
    name: 'Wiederherstellungscode erstellen',
  });
  await expect(recover).toHaveCount(0);
  await row(emil).getByRole('button', { name: 'Verwalten' }).click();
  await recover.click();
  const recovery = page.getByRole('heading', {
    name: `Wiederherstellungscode für ${emil}`,
  });
  await expect(recovery).toBeFocused();
  await expect(page.getByText(recoveryNote)).toBeVisible();

  // A suspension withdraws the code, so its link disappears with it, and
  // signs the person out.
  await row(emil).getByRole('button', { name: 'Zugang sperren' }).click();
  await expect(row(emil).getByText('Gesperrt')).toBeVisible();
  await expect(recovery).toHaveCount(0);
  await expect(
    row(emil).getByRole('button', { name: 'Zugang freigeben' }),
  ).toBeVisible();
  await emilsPage.reload();
  await expect(
    emilsPage.getByRole('button', { name: 'Mit Passkey anmelden' }),
  ).toBeVisible();
  await emilsBrowser.close();

  await row(emil).getByRole('button', { name: 'Löschen' }).click();
  const dialog = page.getByRole('dialog', { name: `${emil} löschen?` });
  await expect(
    dialog.getByRole('button', { name: 'Endgültig löschen' }),
  ).toBeFocused();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Endgültig löschen' }).click();
  await expect(row(emil)).toHaveCount(0);
  await expect(
    page.getByRole('heading', { level: 2, name: 'Konten' }),
  ).toBeFocused();
});

const annasCourses: ReadonlyArray<SampleCourse> = [
  {
    kind: 'language',
    name: 'Englisch',
    targetLanguage: 'en',
    practisesRelatedWords: false,
    books: [
      {
        name: 'Green Line 3',
        units: [
          {
            name: 'Unit 1',
            words: [
              word('the harbour', 'der Hafen', 'due'),
              word('the island', 'die Insel', 'known'),
            ],
          },
        ],
        words: [],
      },
    ],
  },
  {
    kind: 'terms',
    name: 'Biologie',
    terms: [
      {
        term: 'Enzym',
        definition: 'Eiweiß, das eine chemische Reaktion beschleunigt.',
        keyPoints: ['ein Eiweiß', 'beschleunigt eine Reaktion'],
        progress: 'due',
      },
    ],
  },
];

// Two requests in the last week, one of them for less than a cent, and one
// three weeks ago.
const annasRequests: ReadonlyArray<PaidRequest> = [
  {
    daysAgo: 1,
    operation: 'answer-grading',
    provider: 'anthropic',
    model: 'claude-test',
    usd: '0.4271',
  },
  {
    daysAgo: 2,
    operation: 'speech',
    provider: 'polly',
    model: 'generative',
    usd: '0.0029',
  },
  {
    daysAgo: 20,
    operation: 'page-extraction',
    provider: 'anthropic',
    model: 'claude-test',
    usd: '0.65',
  },
];

// Where the browser lets a page draw the list of a choice, as the browser
// of these tests does, the list is drawn in the page's colors and letters.
const expectPeriodListOfThePage = async (
  page: Page,
  period: Locator,
  chosen: Locator,
): Promise<void> => {
  await period.click();
  await expect(chosen).toBeVisible();
  const look = await period.evaluate((select) => {
    const list = getComputedStyle(select, '::picker(select)');
    const body = getComputedStyle(document.body);
    return {
      list: [list.backgroundColor, list.color, list.fontFamily],
      page: [
        getComputedStyle(document.documentElement).backgroundColor,
        body.color,
        body.fontFamily,
      ],
    };
  });
  expect(look.list).toEqual(look.page);
  // The list is as wide as the field it hangs from.
  const [field, entry] = await Promise.all([
    period.boundingBox(),
    chosen.boundingBox(),
  ]);
  expect(entry?.x).toBeGreaterThanOrEqual(field?.x ?? 0);
  expect((entry?.x ?? 0) + (entry?.width ?? 0)).toBeLessThanOrEqual(
    (field?.x ?? 0) + (field?.width ?? 0),
  );
  // The open list is read as well as the page behind it.
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

test('the administrator reads a person’s progress and what the AI cost', async ({
  page,
  database,
  signUp,
}) => {
  const anna = uniqueName('Anna');
  const annasId = await database(writeMember(anna, annasCourses));
  await database(writePaidRequests(annasId, annasRequests));
  await signUp({ name: uniqueName('Robin'), admin: true });
  await page.getByRole('link', { name: 'Personen' }).click();
  const annasRow = page.getByRole('listitem').filter({
    has: page.getByRole('heading', { level: 3, name: anna, exact: true }),
  });
  await annasRow.getByRole('link', { name: 'Lernstand ansehen' }).click();

  // The person's courses, read only: nothing starts practice for them.
  await expect(
    page.getByRole('heading', { level: 1, name: `Lernstand von ${anna}` }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Englisch' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Biologie' })).toBeVisible();
  await expect(page.getByText('Heute noch nicht geübt')).toBeVisible();
  await expect(page.getByRole('main').getByRole('link')).toHaveCount(1);
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.keyboard.press('Escape');

  // The costs are given to the cent. No-break spaces stand before the sign
  // and after "<".
  const costs = page.getByRole('region', { name: 'KI-Kosten' });
  const annasCosts = costs.getByRole('listitem').filter({
    has: page.getByRole('heading', { level: 3, name: anna, exact: true }),
  });
  await expect(annasCosts.getByText('1,08 $', { exact: true })).toBeVisible();
  await expect(annasCosts.getByText('0,43 $', { exact: true })).toBeVisible();
  // What cost less than a cent is not shown as free.
  await expect(annasCosts.getByText('< 0,01 $', { exact: true })).toBeVisible();
  await expect(annasCosts.getByText(fractionsOfACent)).toHaveCount(0);

  const period = page.getByLabel('Zeitraum');
  await expect(period).toHaveValue('30');
  const chosen = page.getByRole('option', { name: 'Letzte 30 Tage' });
  await expectPeriodListOfThePage(page, period, chosen);
  if (await chosen.isHidden()) {
    await period.click();
  }
  await page.getByRole('option', { name: 'Letzte 7 Tage' }).click();
  await expect(period).toHaveValue('7');
  await expect(period).toBeFocused();
  // The request from three weeks ago is left out of the shorter period.
  await expect(annasCosts.getByText('1,08 $', { exact: true })).toHaveCount(0);
  await expect(annasCosts.getByText('0,43 $')).toHaveCount(2);

  // Forced colors take away the ground the field's arrow is drawn as, and
  // the page's mark for the entry the keyboard is on, so the browser draws
  // the list itself.
  await expect(period).toHaveCSS('appearance', 'base-select');
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(period).toHaveCSS('appearance', 'auto');
});
