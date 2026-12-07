import { mobileDeviceTag } from '@davidvornholt/a11y-testing/playwright-config';
import { expect, test } from '@playwright/test';

// An answer keeps its place on its line from the last key typed until its
// card has moved on: when it is judged, and when the copy of it sinks
// behind the rule. The letters move here, so motion stays on.

type Page = Parameters<Parameters<typeof test>[2]>[0]['page'];

// How far a letter may be drawn from where it was typed, in pixels. The
// answer is drawn by the same means before and after, so this is room for
// rounding only.
const SAME_PLACE = 0.01;
// A copy that sinks is laid out apart from the line, and a browser lays
// everything out in steps of a 64th of a pixel, so a copy may be one step
// off.
const COPY_PLACE = 0.02;
// The frames watched after a verdict, with room.
const SETTLED_FRAMES = 40;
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

const global = <Value>(name: string): Value =>
  Reflect.get(globalThis, name) as Value;

// Answers that a word built letter by letter would set differently from the
// text of the line: pairs of letters the typeface moves together, spaces,
// capitals, and a letter with a tail.
const answers = ['memory', 'Tafel', 'to go away', 'New York'];
// The letters whose tails hang under the rule.
const tails = /[gjpqy]/u;

type Letter = { readonly left: number; readonly top: number };

type Frame = {
  // Where the line draws each character of the answer, or nothing when no
  // text stands on the line.
  readonly letters?: Array<Letter>;
  // Whether the rule gives way somewhere under the answer.
  readonly gaps: boolean;
};

type Sunk = {
  // Where each copy that sinks draws the characters, the moment the copies
  // are put on the page: one copy is seen above the rule, one under it.
  readonly copies: ReadonlyArray<ReadonlyArray<Letter>>;
  // The bottom edge of what is seen of the copy above the rule.
  readonly edge: number;
};

// Notes, in the page, what stands on the answer line in every frame
// (__answerFrames, and __answerNow for this moment), and the copies that
// sink when the card moves on (__sunk).
const watchAnswer = (): void => {
  const lettersIn = (root: ParentNode): Array<Letter> | undefined => {
    const text = root.querySelector('.typed-text')?.firstChild;
    if (!text) {
      return;
    }
    return [...(text.textContent ?? '')].map((_, index) => {
      const letter = document.createRange();
      letter.setStart(text, index);
      letter.setEnd(text, index + 1);
      const box = letter.getBoundingClientRect();
      return { left: box.left, top: box.top };
    });
  };
  const now = (): Frame => {
    const stands = document.querySelector('[data-answer-word]');
    const cover = stands?.querySelector<HTMLElement>('.typed-gaps');
    return {
      letters: stands ? lettersIn(stands) : undefined,
      gaps: cover ? cover.style.backgroundImage !== 'none' : false,
    };
  };
  const frames: Array<Frame> = [];
  const watch = () => {
    frames.push(now());
    requestAnimationFrame(watch);
  };
  watch();
  const sunk: Array<Sunk> = [];
  new MutationObserver(() => {
    const copies = [
      ...document.querySelectorAll<HTMLElement>('body > div[aria-hidden]'),
    ].filter((copy) => copy.querySelector('.typed-text'));
    if (copies.length > 0 && sunk.length === 0) {
      sunk.push({
        copies: copies.map((copy) => lettersIn(copy) ?? []),
        edge: copies[0]?.getBoundingClientRect().bottom ?? 0,
      });
    }
  }).observe(document.body, { childList: true });
  Object.defineProperty(globalThis, '__answerFrames', { get: () => frames });
  Object.defineProperty(globalThis, '__answerNow', { get: now });
  Object.defineProperty(globalThis, '__sunk', { get: () => sunk });
};

const expectSamePlace = (
  letters: ReadonlyArray<Letter> | undefined,
  typed: ReadonlyArray<Letter>,
  within = SAME_PLACE,
): void => {
  expect(letters).toHaveLength(typed.length);
  for (const [index, letter] of (letters ?? []).entries()) {
    expect(Math.abs(letter.left - (typed[index]?.left ?? 0))).toBeLessThan(
      within,
    );
    expect(Math.abs(letter.top - (typed[index]?.top ?? 0))).toBeLessThan(
      within,
    );
  }
};

// A round that asks for these answers, watched.
const open = async (page: Page, words: ReadonlyArray<string>) => {
  await page.goto(
    `/?state=practice-session&words=${encodeURIComponent(words.join('|'))}`,
  );
  await expect(page.getByLabel('Deine Antwort')).toBeVisible();
  await page.evaluate(watchAnswer);
};

// Where the line draws the answer now.
const drawnNow = async (page: Page): Promise<ReadonlyArray<Letter>> =>
  (await page.evaluate(global<Frame>, '__answerNow')).letters ?? [];

for (const answer of answers) {
  test(`the answer "${answer}" stands on exactly as it was typed`, {
    tag: mobileDeviceTag,
  }, async ({ page }) => {
    await open(page, [answer, 'holiday']);
    const field = page.getByLabel('Deine Antwort');
    await field.fill(answer);
    const typed = await drawnNow(page);
    expect(typed).toHaveLength([...answer].length);
    const before = (await page.evaluate(global<Array<Frame>>, '__answerFrames'))
      .length;

    await field.press('Enter');
    await expect(page.getByText('Richtig')).toBeVisible();
    await expect
      .poll(
        async () =>
          (await page.evaluate(global<Array<Frame>>, '__answerFrames')).length,
      )
      .toBeGreaterThan(before + SETTLED_FRAMES);
    const frames = (
      await page.evaluate(global<Array<Frame>>, '__answerFrames')
    ).slice(before);
    const tailed = tails.test(answer);
    for (const frame of frames) {
      // No frame is without the answer, and no letter of it moves.
      expectSamePlace(frame.letters, typed);
      expect(frame.gaps).toBe(tailed);
    }
  });
}

// The copies that sink start where the answer stood, are cut off at the
// top of the rule, and are gone once they have sunk.
const expectSinksFrom = async (
  page: Page,
  typed: ReadonlyArray<Letter>,
  rule: number,
) => {
  await expect
    .poll(
      async () => (await page.evaluate(global<Array<Sunk>>, '__sunk')).length,
    )
    .toBe(1);
  const [sunk] = await page.evaluate(global<Array<Sunk>>, '__sunk');
  expect(sunk?.copies).toHaveLength(2);
  for (const copy of sunk?.copies ?? []) {
    expectSamePlace(copy, typed, COPY_PLACE);
  }
  expect(Math.abs((sunk?.edge ?? 0) - rule)).toBeLessThan(COPY_PLACE);
  await expect(page.locator('body > div[aria-hidden]')).toHaveCount(0);
};

const ruleTop = (page: Page): Promise<number> =>
  page
    .locator('.word-line-rule')
    .first()
    .evaluate((rule) => rule.getBoundingClientRect().top);

test('a right answer starts to sink from where it stands', {
  tag: mobileDeviceTag,
}, async ({ page }) => {
  await open(page, ['to go away', 'holiday']);
  const field = page.getByLabel('Deine Antwort');
  await field.fill('to go away');
  await field.press('Enter');
  await expect(page.getByText('Richtig')).toBeVisible();
  const typed = await drawnNow(page);
  expect(typed).toHaveLength('to go away'.length);
  const rule = await ruleTop(page);

  await page.getByRole('button', { name: 'Weiter' }).press('Enter');
  await expect(page.getByText('Wort 2')).toBeVisible();
  await expectSinksFrom(page, typed, rule);
});

test('a missed answer that was written out starts to sink from where it was written', {
  tag: mobileDeviceTag,
}, async ({ page }) => {
  await open(page, ['to go away', 'holiday']);
  await page.getByLabel('Deine Antwort').fill('to go awy');
  await page.getByLabel('Deine Antwort').press('Enter');
  await expect(page.getByText('Noch nicht sicher')).toBeVisible();
  const copy = page.getByLabel('Schreib die Antwort ab');
  await copy.fill('to go away');
  const typed = await drawnNow(page);
  expect(typed).toHaveLength('to go away'.length);
  const rule = await ruleTop(page);

  await copy.press('Enter');
  await expect(page.getByText('Wort 2')).toBeVisible();
  await expectSinksFrom(page, typed, rule);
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

for (const { answer, seen } of [
  { answer: 'Tafel', seen: 'nothing' },
  { answer: 'to go away', seen: 'its tails' },
]) {
  test(`under the rule a sinking "${answer}" shows ${seen}`, async ({
    page,
  }) => {
    await open(page, [answer, 'holiday']);
    await page.evaluate(holdSinking, SUNK_PARTWAY);
    const field = page.getByLabel('Deine Antwort');
    await field.fill(answer);
    await field.press('Enter');
    await expect(page.getByText('Richtig')).toBeVisible();
    await page.getByRole('button', { name: 'Weiter' }).press('Enter');
    await expect(page.getByText('Wort 2')).toBeVisible();

    const { strip, sameWithout } = await lookUnderRule(page);
    expect(await sameWithout(strip)).toBe(seen === 'nothing');
  });
}

// A text too wide for its line scrolls and is cut off at the ends of the
// line. A tail that has scrolled out at the start stays out while the line
// sinks.
test('a tail that has scrolled out of its line stays unseen as the line sinks', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await open(page, [WIDE_ANSWER, 'holiday']);
  await page.evaluate(holdSinking, SUNK_PARTWAY);
  await page.getByLabel('Deine Antwort').fill('x');
  await page.getByLabel('Deine Antwort').press('Enter');
  await expect(page.getByText('Noch nicht sicher')).toBeVisible();
  const copy = page.getByLabel('Schreib die Antwort ab');
  await copy.fill(WIDE_ANSWER);
  // Part of the first letter, a g, is out of the line at its start.
  await copy.evaluate((field: HTMLInputElement, hidden) => {
    field.scrollLeft = hidden;
  }, SCROLLED_OUT);
  await expect(page.locator('[data-answer-word] .word')).toHaveCSS(
    'translate',
    `${-SCROLLED_OUT}px`,
  );

  await copy.press('Enter');
  await expect(page.getByText('Wort 2')).toBeVisible();
  const { strip, sameWithout } = await lookUnderRule(page);
  // What lies before the start of the line, as far as a copy reaches.
  expect(await sameWithout({ ...strip, width: SCROLLED_OUT })).toBe(true);
});

// A judged answer stands on its line as long as it fits there at the
// line's smallest size. When the page narrows under it, it is set as text
// that wraps, so all of it can still be read, and it stands on its line
// again once there is room.
test('a judged answer that no longer fits its line wraps until it fits again', async ({
  page,
}) => {
  const phrase = 'to take something into consideration';
  await open(page, [phrase, 'holiday']);
  await page.getByLabel('Deine Antwort').fill(phrase);
  await page.getByLabel('Deine Antwort').press('Enter');
  await expect(page.getByText('Richtig')).toBeVisible();
  const asText = page.locator('p').getByText(phrase, { exact: true });
  const wide = page.viewportSize();
  await expect(asText).toBeHidden();

  await page.setViewportSize(PHONE);
  await expect(asText).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  if (wide) {
    await page.setViewportSize(wide);
  }
  await expect(asText).toBeHidden();
  await expect(page.locator('[data-answer-word] .word')).toBeVisible();
});

test('nothing sinks where motion is reduced', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, ['memory', 'holiday']);
  const field = page.getByLabel('Deine Antwort');
  await field.fill('memory');
  await field.press('Enter');
  await expect(page.getByText('Richtig')).toBeVisible();

  await page.getByRole('button', { name: 'Weiter' }).press('Enter');
  await expect(page.getByText('Wort 2')).toBeVisible();
  expect(await page.evaluate(global<Array<Sunk>>, '__sunk')).toHaveLength(0);
});
