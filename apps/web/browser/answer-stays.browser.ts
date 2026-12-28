import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { mobileDeviceTag } from '@davidvornholt/browser-testing/playwright-config';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import {
  drawnNow,
  expectNextCard,
  expectSamePlace,
  expectSinksFrom,
  type Frame,
  frameCount,
  pageGlobal,
  ruleTop,
  SETTLED_FRAMES,
  sinkCount,
  watchAnswer,
} from './answer-motion';
import { test } from './journey';
import {
  dueCourse,
  firstCourseId,
  judgeRejects,
  openPractice,
  promptOf,
} from './practice-card';

// An answer keeps its place on its line from the last key typed until its
// card has moved on: when it is judged, and when the copy of it sinks
// behind the rule. The letters move here, so motion stays on.

// When the copies that sink are stopped to be looked at, in milliseconds:
// far enough down that the feet of the letters would be under the rule, and
// not so far that the tails have left what is seen of them.
const SUNK_PARTWAY = 80;
// A phone, and an answer short enough to be written out on one line that
// is still too wide for it, as only a made-up one is. It begins with a
// tail. Then how far the line is scrolled, in pixels: part of the first
// letter.
const PHONE = { width: 320, height: 700 };
const WIDE_ANSWER = 'gummy mammoth wwwwwww';
const SCROLLED_OUT = 10;
// Longer than a phone's answer line is wide.
const PHRASE = 'to take something into consideration';
// The letters whose tails hang under the rule.
const tails = /[gjpqy]/u;

// Answers that a word built letter by letter would set differently from the
// text of the line: pairs of letters the typeface moves together, spaces,
// capitals, and a letter with a tail. Each with the prompt that asks for it.
const standing = new Map([
  ['Erinnerung', 'memory'],
  ['die Wandtafel', 'Tafel'],
  ['weggehen', 'to go away'],
  ['die Stadt New York', 'New York'],
]);

// Every look the key takes from now on (__keyLooks).
const watchKey = (form: Element) => {
  const looks: Array<string> = [];
  let pressedAt = 0;
  let checkingAt = Number.POSITIVE_INFINITY;
  form.addEventListener(
    'keydown',
    () => {
      pressedAt = performance.now();
    },
    { capture: true },
  );
  const note = () => {
    const key = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    const look = `${key?.textContent}${key?.disabled ? ', disabled' : ''}`;
    if (looks.at(-1) !== look) {
      looks.push(look);
      if (look.startsWith('Wird geprüft')) {
        checkingAt = performance.now();
      }
    }
  };
  note();
  new MutationObserver(note).observe(form, {
    attributes: true,
    characterData: true,
    childList: true,
    subtree: true,
  });
  Object.defineProperty(globalThis, '__keyLooks', { get: () => looks });
  // How long after the last key the key said it was checking, if it did.
  Object.defineProperty(globalThis, '__keyCheckingAfter', {
    get: () => checkingAt - pressedAt,
  });
};

// Answers the card shown rightly and checks that, from the last key until
// it has come to rest after its verdict, no frame is without the answer and
// no letter of it moves. Returns the prompt and where the answer stands.
const answerStandsStill = async (
  page: Page,
  beforeVerdict: () => Promise<void> = () => Promise.resolve(),
) => {
  const prompt = await promptOf(page);
  const answer = standing.get(prompt) ?? '';
  const field = page.getByLabel('Deine Antwort');
  await field.fill(answer);
  await beforeVerdict();
  const typed = await drawnNow(page);
  expect(typed).toHaveLength([...answer].length);
  const before = await frameCount(page);

  await field.press('Enter');
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  await expect
    .poll(() => frameCount(page))
    .toBeGreaterThan(before + SETTLED_FRAMES);
  const frames = (
    await page.evaluate(pageGlobal<Array<Frame>>, '__answerFrames')
  ).slice(before);
  for (const frame of frames) {
    expectSamePlace(frame.letters, typed);
    expect(frame.gaps).toBe(tails.test(answer));
  }
  return { prompt, typed, rule: await ruleTop(page) };
};

const checkingLook = 'Wird geprüft …, disabled';

const moveOn = (page: Page) =>
  page.getByRole('button', { name: 'Weiter' }).press('Enter');

test('an answer keeps its place from the last key until its card has moved on', {
  tag: mobileDeviceTag,
}, async ({ page, signUp, database }) => {
  const member = await signUp({
    courses: [
      dueCourse([...standing].map(([prompt, target]) => [target, prompt])),
    ],
  });
  await openPractice(page, await firstCourseId(database, member));
  await page.evaluate(watchAnswer);

  const first = await answerStandsStill(page, () =>
    page.locator('main form').evaluate(watchKey),
  );
  // A quick answer leaves the key as it is until the verdict. The app says
  // "Wird geprüft …" only once a check has taken longer than it waits for a
  // server (400 ms), which a busy machine can cause.
  await expect(page.getByRole('button', { name: 'Weiter' })).toBeFocused();
  const looks = await page.evaluate(pageGlobal<Array<string>>, '__keyLooks');
  const checkingAfter = await page.evaluate(
    pageGlobal<number>,
    '__keyCheckingAfter',
  );
  expect(looks.filter((look) => look !== checkingLook)).toEqual([
    'Prüfen',
    'Weiter',
  ]);
  expect(checkingAfter).toBeGreaterThanOrEqual(400);
  // A right answer starts to sink from where it stands.
  await moveOn(page);
  await expectNextCard(page, first.prompt);
  await expectSinksFrom(page, 1, first.typed, first.rule);

  const second = await answerStandsStill(page);
  await moveOn(page);
  await expectNextCard(page, second.prompt);
  await expectSinksFrom(page, 2, second.typed, second.rule);

  // Nothing sinks where motion is reduced.
  const third = await answerStandsStill(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await moveOn(page);
  await expectNextCard(page, third.prompt);
  expect(await sinkCount(page)).toBe(2);

  await answerStandsStill(page);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
});

// Stops the copies that sink partway down and keeps them fully seen, so
// that what they show can be looked at.
const holdSinking = (partway: number): void => {
  new MutationObserver(() => {
    for (const animation of document.getAnimations()) {
      const moved =
        animation.effect instanceof KeyframeEffect
          ? animation.effect.target
          : null;
      const frame = moved?.closest('body > div[aria-hidden]');
      if (frame && moved === frame) {
        // The copy under the rule fades as it goes.
        animation.cancel();
      } else if (frame) {
        animation.pause();
        animation.currentTime = partway;
      }
    }
  }).observe(document.body, { childList: true });
};

// The copy under the rule once the copies are held, and a look at a piece
// of the page with and without it.
const lookUnderRule = async (page: Page) => {
  const copies = page.locator('body > div[aria-hidden]');
  await expect(copies).toHaveCount(2);
  const under = copies.nth(1);
  const strip = (await under.boundingBox()) ?? {
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  };
  const sameWithout = async (piece: typeof strip): Promise<boolean> => {
    const look = () => page.screenshot({ clip: piece });
    // The next card has come to rest, so only the copy can make a difference.
    await expect
      .poll(async () => (await look()).equals(await look()))
      .toBe(true);
    const sinking = await look();
    await under.evaluate((frame: HTMLElement) => {
      frame.style.display = 'none';
    });
    return sinking.equals(await look());
  };
  return { strip, sameWithout };
};

// Answers a card rightly and moves on, with the copies that sink held
// partway down.
const answerAndHold = async (page: Page, prompt: string, answer: string) => {
  await page.evaluate(holdSinking, SUNK_PARTWAY);
  const field = page.getByLabel('Deine Antwort');
  await field.fill(answer);
  await field.press('Enter');
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Weiter' }).press('Enter');
  await expectNextCard(page, prompt);
};

test('a judged answer keeps to its line until it sinks behind the rule', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({
    courses: [
      dueCourse([
        ['Tafel', 'die Wandtafel'],
        ['to go away', 'weggehen'],
        [WIDE_ANSWER, 'ein Mammut'],
        [PHRASE, 'etwas berücksichtigen'],
        ['holiday', 'Ferien'],
      ]),
    ],
  });
  const courseId = await firstCourseId(database, member);
  const wide = page.viewportSize() ?? { width: 1280, height: 720 };

  // Under the rule a sinking word without tails shows nothing.
  await openPractice(page, courseId, 'die Wandtafel');
  await answerAndHold(page, 'die Wandtafel', 'Tafel');
  const plain = await lookUnderRule(page);
  expect(await plain.sameWithout(plain.strip)).toBe(true);

  // One with tails shows them.
  await openPractice(page, courseId, 'weggehen');
  await answerAndHold(page, 'weggehen', 'to go away');
  const tailed = await lookUnderRule(page);
  expect(await tailed.sameWithout(tailed.strip)).toBe(false);

  // A text too wide for its line scrolls and is cut off at the ends of the
  // line. A tail that has scrolled out at the start stays out while the
  // line sinks.
  await judgeRejects('mammothq');
  await page.setViewportSize(PHONE);
  await openPractice(page, courseId, 'ein Mammut');
  await page.evaluate(holdSinking, SUNK_PARTWAY);
  await page.getByLabel('Deine Antwort').fill('mammothq');
  await page.getByLabel('Deine Antwort').press('Enter');
  await expect(page.getByText('Noch nicht sicher')).toBeVisible();
  const copy = page.getByLabel('Schreib die Antwort ab');
  await copy.fill(WIDE_ANSWER);
  // Part of the first letter, a g, is out of the line at its start.
  await copy.evaluate((input: HTMLInputElement, hidden) => {
    input.scrollLeft = hidden;
  }, SCROLLED_OUT);
  await expect(page.locator('main [data-answer-word] .word')).toHaveCSS(
    'translate',
    `${-SCROLLED_OUT}px`,
  );
  await copy.press('Enter');
  await expectNextCard(page, 'ein Mammut');
  const scrolled = await lookUnderRule(page);
  // What lies before the start of the line, as far as a copy reaches.
  expect(
    await scrolled.sameWithout({ ...scrolled.strip, width: SCROLLED_OUT }),
  ).toBe(true);

  // A judged answer stands on its line as long as it fits there at the
  // line's smallest size. When the page narrows under it, it is set as text
  // that wraps, so all of it can still be read, and it stands on its line
  // again once there is room.
  await page.setViewportSize(wide);
  await openPractice(page, courseId, 'etwas berücksichtigen');
  await page.getByLabel('Deine Antwort').fill(PHRASE);
  await page.getByLabel('Deine Antwort').press('Enter');
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  const asText = page.locator('p').getByText(PHRASE, { exact: true });
  await expect(asText).toBeHidden();
  await page.setViewportSize(PHONE);
  await expect(asText).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.setViewportSize(wide);
  await expect(asText).toBeHidden();
  await expect(page.locator('main [data-answer-word] .word')).toBeVisible();
});

// A phrase to copy stands on one line on a wide screen and wraps on a
// phone, so another field takes the place of the first as a phone is turned.
test('a copy goes on where it was when the phone is turned', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({
    courses: [dueCourse([[PHRASE, 'etwas berücksichtigen']])],
  });
  const landscape = { width: PHONE.height, height: PHONE.width };
  await page.setViewportSize(landscape);
  await openPractice(page, await firstCourseId(database, member));
  await page.getByRole('button', { name: 'Weiß ich nicht' }).click();
  const copy = page.getByLabel('Schreib die Antwort ab');
  await expect(copy).toBeFocused();
  await copy.pressSequentially('to take consideration');
  // The cursor goes back to where a word is missing.
  await copy.evaluate((input: HTMLInputElement, place) => {
    input.setSelectionRange(place, place);
  }, 'to take '.length);

  await page.setViewportSize(PHONE);
  await expect(page.locator('textarea')).toBeFocused();
  await page.keyboard.type('something ');
  await expect(copy).toHaveValue('to take something consideration');

  await page.setViewportSize(landscape);
  await expect(page.locator('main input')).toBeFocused();
  await page.keyboard.type('into ');
  await expect(copy).toHaveValue(PHRASE);
  await page.keyboard.press('Enter');
  await expect(copy).toBeHidden();
});
