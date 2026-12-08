import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { markRecordings, recordingsAreHeardAs } from './fake-providers/script';
import { test } from './journey';

// Chromium's fake microphone plays a tone, and its fake prompt allows it.
// With that prompt the browser allows the microphone whatever permission the
// context sets, and without it headless Chromium refuses every request as
// unsupported, so a blocked or unanswered microphone is set on the page
// itself (see `microphone`).
test.use({
  contextOptions: { reducedMotion: 'reduce' },
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
    ],
  },
});

// Verses from the Luther Bible of 1912, which is in the public domain.
const verse =
  'Also hat Gott die Welt geliebt, daß er seinen eingeborenen Sohn gab, auf daß alle, die an ihn glauben, nicht verloren werden, sondern das ewige Leben haben.';
const psalm = 'Der HERR ist mein Hirte; mir wird nichts mangeln.';
const typedStart = 'Also hat Gott die Welt geliebt,';
// Recognition cannot hear "daß" apart from "das".
const spokenRest = verse.slice(typedStart.length + 1).replaceAll('daß', 'das');
const stopLabel = /^Aufnahme beenden/u;
const recognitionFailed =
  'Die Aufnahme konnte nicht in Text umgewandelt werden. Versuche es noch einmal.';

// The microphone as the browser hands it out: allowed, blocked by the
// person, or behind a prompt they never answer.
const microphone = (page: Page, state: 'allowed' | 'blocked' | 'unanswered') =>
  page.evaluate((wanted) => {
    const devices = navigator.mediaDevices;
    const allowed: typeof devices.getUserMedia =
      Reflect.get(globalThis, '__allowedMicrophone') ??
      devices.getUserMedia.bind(devices);
    Reflect.set(globalThis, '__allowedMicrophone', allowed);
    const states: Record<typeof wanted, typeof devices.getUserMedia> = {
      allowed,
      blocked: () =>
        Promise.reject(
          new DOMException('Permission denied', 'NotAllowedError'),
        ),
      unanswered: () => new Promise(() => undefined),
    };
    devices.getUserMedia = states[wanted];
  }, state);

const practise = async (page: Page, collection: string) => {
  await page.goto('/');
  await page.getByRole('link', { exact: true, name: collection }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: collection }),
  ).toBeVisible();
  await page.getByRole('link', { name: '1 Karte üben' }).click();
};

const card = (page: Page) => ({
  answer: page.getByLabel('Deine Antwort'),
  dictate: page.getByRole('button', { name: 'Diktieren' }),
  check: page.getByRole('button', { name: 'Prüfen' }),
});

// The recording goes to the server, which hands it to the fake
// speech-to-text provider. Until `hear`, the provider fails it; after that,
// it hears the rest of the verse, and the browser's request is held until
// `recognize` lets it through, as a slow connection would.
const routeRecognition = async (page: Page) => {
  const mark = await markRecordings(page);
  let held = false;
  let recognize = (): void => undefined;
  const heard = new Promise<void>((resolve) => {
    recognize = resolve;
  });
  const uploads: Array<{
    readonly type: string | null;
    readonly bytes: number;
  }> = [];
  await page.route('**/api/dictations', async (route) => {
    if (held) {
      const request = route.request();
      uploads.push({
        type: await request.headerValue('content-type'),
        bytes: request.postDataBuffer()?.byteLength ?? 0,
      });
      await heard;
    }
    await route.fallback();
  });
  return {
    hear: async () => {
      await recordingsAreHeardAs(mark, spokenRest);
      held = true;
    },
    recognize: () => recognize(),
    uploads,
  };
};

// Records for a second, so there is audio to send. The answer waits.
const record = async (page: Page) => {
  await card(page).dictate.click();
  const stop = page.getByRole('button', { name: stopLabel });
  await expect(stop).toContainText('0:01');
  await expect(card(page).check).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Weiß ich nicht' }),
  ).toBeDisabled();
  return stop;
};

// A blocked microphone says how to allow it, and a failed recognition says
// so and keeps the typed answer.
const failToDictate = async (page: Page) => {
  const { answer, dictate, check } = card(page);
  await microphone(page, 'blocked');
  await dictate.click();
  await expect(page.getByRole('alert')).toHaveText(
    'Wordhold darf das Mikrofon nicht benutzen. Erlaube es in den Einstellungen deines Browsers.',
  );
  await expect(dictate).toBeEnabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await microphone(page, 'allowed');

  await (await record(page)).click();
  await expect(page.getByRole('alert')).toHaveText(recognitionFailed);
  await expect(answer).toHaveValue(typedStart);
  await expect(dictate).toBeFocused();
  await expect(check).toBeEnabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

// Escape does not leave the card while a recording runs or is recognized,
// since leaving turns the microphone off and drops what was spoken.
const recordPastEscape = async (page: Page) => {
  await page.evaluate(() => {
    Reflect.set(globalThis, '__wayBackTaken', false);
    document
      .querySelector('[data-back-link]')
      ?.addEventListener('click', () =>
        Reflect.set(globalThis, '__wayBackTaken', true),
      );
  });
  const wayBackTaken = () =>
    page.evaluate(() => Reflect.get(globalThis, '__wayBackTaken') as unknown);
  const stop = await record(page);
  await page.keyboard.press('Escape');
  expect(await wayBackTaken()).toBe(false);
  await stop.click();
  await expect(
    page.getByRole('button', { name: 'Wird erkannt …' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await wayBackTaken()).toBe(false);
};

// The spoken text joins the typed start, and words that sound right are
// forgiven.
const checkJoinedAnswer = async (
  page: Page,
  uploads: Awaited<ReturnType<typeof routeRecognition>>['uploads'],
) => {
  const { answer, check } = card(page);
  await expect(answer).toHaveValue(`${typedStart} ${spokenRest}`);
  expect(uploads).toHaveLength(1);
  const [upload] = uploads;
  expect(upload?.type).toBe('audio/pcm; rate=16000; channels=1');
  // At least a second of 16-bit samples at 16 kHz, in whole samples.
  expect(upload?.bytes).toBeGreaterThanOrEqual(32_000);
  expect((upload?.bytes ?? 1) % 2).toBe(0);
  await check.click();
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      '2 gleich klingende Wörter bei 27 Wörtern. Gleich klingende Wörter zählen nicht als Fehler.',
    ),
  ).toBeVisible();
  await expect(page.getByText('daß (gehört als das)')).toHaveCount(2);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

// An unanswered microphone prompt does not hold up the next answer.
const answerPastSilentPrompt = async (page: Page) => {
  const { answer, dictate, check } = card(page);
  await practise(page, 'Psalmen');
  await expect(
    page.getByRole('heading', { level: 2, name: 'Psalm 23,1' }),
  ).toBeVisible();
  await microphone(page, 'unanswered');
  await answer.fill(psalm);
  await dictate.click();
  const starting = page.getByRole('button', {
    name: 'Mikrofon wird gestartet …',
  });
  await expect(starting).toBeVisible();
  await check.click();
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  await expect(starting).toHaveCount(0);
};

test('a text is dictated after a blocked microphone and a failed recognition', async ({
  page,
  signUp,
}) => {
  await signUp({
    courses: [
      {
        kind: 'texts',
        name: 'Bibelverse',
        texts: [{ title: 'Johannes 3,16', text: verse, progress: 'due' }],
      },
      // A collection of its own, so its card comes second.
      {
        kind: 'texts',
        name: 'Psalmen',
        texts: [{ title: 'Psalm 23,1', text: psalm, progress: 'due' }],
      },
    ],
  });
  await practise(page, 'Bibelverse');
  await card(page).answer.fill(typedStart);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  const recognition = await routeRecognition(page);
  await failToDictate(page);
  await recognition.hear();
  await recordPastEscape(page);
  recognition.recognize();
  await checkJoinedAnswer(page, recognition.uploads);
  await answerPastSilentPrompt(page);
});
