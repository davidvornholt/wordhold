import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page, Request and Route through playwright/test, a chain Biome does not follow.
import { expect, type Page, type Request, type Route } from '@playwright/test';
import { word } from '../src/features/sample-data/content/sample-models';
import { speechFails, speechTakes } from './fake-providers/script';
import { test } from './journey';
import {
  courseIdOf,
  englishCourse,
  vocabularyReading,
  writeImportSession,
} from './page-photos';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const providerName = /Polly/u;
const technicalAudioLabel = /Audio/u;
const stackPath = /\/imports\/[^/]+$/u;

// Words no other journey speaks, so the fake speech fails or lags for these
// alone.
const failing = 'the zorblefinch';
const slow = 'the quintomarble';
const later = 'the vexillumpad';

type RecoveryPages = {
  readonly sessionId: string;
  readonly failing: string;
  readonly slow: string;
  readonly later: string;
};

// The overview's and the page's recovery ask the server to speak a page's
// missing words with one request per page, which carries the page's id.
const isRecoveryOf = (pageId: string) => (request: Request) =>
  request.method() === 'POST' &&
  request.url().includes('/_serverFn/') &&
  (request.postData() ?? '').includes(pageId);

const countAttempts = (page: Page, pages: RecoveryPages) => {
  const attempts = { failing: 0, slow: 0, later: 0 };
  page.on('request', (request) => {
    for (const kind of ['failing', 'slow', 'later'] as const) {
      if (isRecoveryOf(pages[kind])(request)) {
        attempts[kind] += 1;
      }
    }
  });
  return attempts;
};

const missingHeading = (page: Page) =>
  page.getByRole('heading', { name: 'Aussprache noch nicht vollständig' });

// The overview creates the missing pronunciation on its own, one page after
// another, goes on past a page that fails, and tries failed pages again only
// when asked.
const recoverOnTheOverview = async (page: Page, pages: RecoveryPages) => {
  const attempts = countAttempts(page, pages);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Aussprache wird erstellt' }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expect(missingHeading(page)).toBeVisible();
  await expect(
    page.getByText('Für 2 Vokabeln fehlt noch die Aussprache.'),
  ).toBeVisible();
  // The recovered page reloaded the overview, which did not start on the
  // failed pages again.
  expect(attempts).toEqual({ failing: 1, slow: 1, later: 1 });
  await expect(
    page.getByRole('heading', { name: 'Offene Importe' }),
  ).toHaveCount(0);
  await expect(page.getByText(providerName)).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: technicalAudioLabel }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: technicalAudioLabel }),
  ).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  await page
    .getByRole('button', { name: 'Aussprache erneut erstellen' })
    .click();
  await expect.poll(() => attempts).toEqual({ failing: 2, slow: 1, later: 2 });
  await expect(missingHeading(page)).toBeVisible();
};

// A page opened again after its import retries its pronunciation at once
// and says so. The connection drops while it does, and the page offers
// another attempt, which brings the learner back to the overview.
const recoverOnThePage = async (page: Page, pageId: string) => {
  let held: Route | undefined;
  await page.route('**/_serverFn/**', async (route) => {
    if (isRecoveryOf(pageId)(route.request())) {
      held = route;
      return;
    }
    await route.fallback();
  });
  await page.goto(`/pages/${pageId}/verify`);
  await expect(
    page.getByRole('heading', { name: 'Import abgeschlossen' }),
  ).toBeVisible();
  await expect(page.getByRole('status')).toHaveText(
    'Aussprache wird erstellt …',
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expect.poll(() => held).toBeDefined();
  await held?.abort('connectionreset');
  await page.unroute('**/_serverFn/**');
  await expect(page.getByRole('alert')).toHaveText(
    'Die Aussprache konnte noch nicht erstellt werden.',
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  await speechTakes('zorblefinch', 1500);
  await page.getByRole('button', { name: 'Erneut versuchen' }).click();
  const working = page.getByRole('button', { name: 'Wird erstellt …' });
  await expect(working).toBeFocused();
  await expect(working).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('status')).toHaveText(
    'Aussprache wird erstellt …',
  );
  await expect(page).toHaveURL('/');
  await expect(
    page.getByText('Für 1 Vokabel fehlt noch die Aussprache.'),
  ).toBeVisible();
};

// A learner who leaves for the page stack while the pronunciation is made
// stays there once it arrives. The page would leave right after reloading
// the stack, so the test waits for that reload and one more frame.
const leaveDuringRecovery = async (page: Page, pages: RecoveryPages) => {
  const visited: Array<string> = [];
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) {
      visited.push(new URL(frame.url()).pathname);
    }
  });
  let recovered = false;
  let stackReloaded = false;
  page.on('requestfinished', (request) => {
    if (isRecoveryOf(pages.later)(request)) {
      recovered = true;
    } else if (
      recovered &&
      request.method() === 'GET' &&
      request.url().includes(pages.sessionId)
    ) {
      stackReloaded = true;
    }
  });

  await speechTakes('vexillumpad', 1500);
  await page.goto(`/pages/${pages.later}/verify`);
  await expect(page.getByRole('status')).toHaveText(
    'Aussprache wird erstellt …',
  );
  await page.getByRole('link', { name: 'Seitenstapel' }).click();
  const stack = page.getByRole('heading', { name: 'Seiten im Stapel' });
  await expect(stack).toBeVisible();
  await expect.poll(() => stackReloaded).toBe(true);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(resolve)),
  );
  expect(visited.at(-1)).toMatch(stackPath);
  expect(visited).not.toContain('/');
  await expect(stack).toBeVisible();
};

test('pronunciation that failed during an import is recovered on the overview and on the page', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({
    courses: [
      englishCourse([
        {
          name: 'Unit 1',
          words: [
            word(failing, 'der Zorbelfink', 'met'),
            word(slow, 'die Quintomurmel', 'met'),
            word(later, 'das Vexillumpolster', 'met'),
          ],
        },
      ]),
    ],
  });
  // Three pages of one batch, imported a minute apart, whose words have no
  // pronunciation yet: the speech service failed while they were imported.
  const courseId = await database(courseIdOf(member.userId, 'English A2'));
  const importedAt = Date.now() - 10 * 60_000;
  const { sessionId, pageIds } = await database(
    writeImportSession({
      courseId,
      capturedAt: new Date(importedAt),
      pages: [failing, slow, later].map((target, index) => ({
        reading: vocabularyReading([]),
        verifiedAt: new Date(importedAt + index * 60_000),
        entries: [target],
      })),
    }),
  );
  const [failingPage = '', slowPage = '', laterPage = ''] = pageIds;
  const pages = {
    sessionId,
    failing: failingPage,
    slow: slowPage,
    later: laterPage,
  };
  await speechFails('zorblefinch');
  await speechTakes('quintomarble', 2500);
  await speechFails('vexillumpad');

  await recoverOnTheOverview(page, pages);
  await recoverOnThePage(page, pages.failing);
  await leaveDuringRecovery(page, pages);

  // Every page has its pronunciation now.
  await page.getByRole('link', { name: 'Zur Übersicht' }).click();
  await expect(page.getByText('Angemeldet als Lena')).toBeVisible();
  await expect(missingHeading(page)).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Aussprache wird erstellt' }),
  ).toHaveCount(0);
});
