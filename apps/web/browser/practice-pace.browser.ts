import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import {
  drawnNow,
  expectNextCard,
  expectSinksFrom,
  pageGlobal,
  ruleTop,
  SETTLED_FRAMES,
  watchAnswer,
} from './answer-motion';
import { test } from './journey';
import {
  dueCourse,
  firstCourseId,
  judgeRejects,
  openPractice,
  promptOf,
  releaseJudge,
} from './practice-card';

// How a practice card moves from typing to its verdict, and on to the next
// card. The letters move here, so motion stays on.

// How far a kept letter may be drawn from where it was typed in the first
// frame that shows the right word, in pixels: by then it has moved for one
// frame towards its place in that word, which is set wider than what is
// typed.
const KEPT_AT_FIRST = 3;

// Missed answers with a letter swapped for another, so the right word has
// as many letters, by the prompt that asks for them. `kept` are the
// characters that are right letters, and `later` is how far one may end up
// from where it was typed, in pixels: a word that stands is set wider than
// what is typed, and wider again at each space. Letters measured as a
// standing word instead of as the typed text would start that much off
// after three spaces.
const missed = new Map([
  [
    'Erinnerung',
    { typed: 'memroy', right: 'memory', kept: [0, 1, 2, 5], later: 8 },
  ],
  [
    'weit weggehen',
    {
      typed: 'to go far awoy',
      right: 'to go far away',
      kept: [0, 1, 3, 4, 6, 7, 8, 10, 11, 13],
      later: 24,
    },
  ],
]);

// Notes where the letters of the right word that stands on the line are,
// frame by frame (__keptFrames). Those that were missing are outlines and
// are left out.
const watchKeptLetters = () => {
  const frames: Array<ReadonlyArray<number>> = [];
  const watch = () => {
    const letters = [
      ...document.querySelectorAll<HTMLElement>(
        'main [data-answer-word] .letter:not(.letter-hollow)',
      ),
    ];
    if (letters.length > 0) {
      frames.push(
        letters
          .filter((letter) => letter.style.visibility !== 'hidden')
          .map((letter) => letter.getBoundingClientRect().left),
      );
    }
    requestAnimationFrame(watch);
  };
  watch();
  Object.defineProperty(globalThis, '__keptFrames', { get: () => frames });
};

const keptFrames = (page: Page) =>
  page.evaluate(pageGlobal<Array<Array<number>>>, '__keptFrames');

// Where the line draws the given characters of what is typed.
const typedLefts = (page: Page, places: ReadonlyArray<number>) =>
  page.locator('main .typed-text').evaluate((drawn, indexes) => {
    const text = drawn.firstChild;
    return indexes.map((index) => {
      const letter = document.createRange();
      if (text) {
        letter.setStart(text, index);
        letter.setEnd(text, index + 1);
      }
      return letter.getBoundingClientRect().left;
    });
  }, places);

// Types the missed answer the card shown asks for. Returns what the card
// asks and where the line draws the letters that are right.
const typeMissed = async (page: Page) => {
  const prompt = await promptOf(page);
  const missedAnswer = missed.get(prompt) ?? {
    typed: '',
    right: '',
    kept: [],
    later: 0,
  };
  await page.getByLabel('Deine Antwort').fill(missedAnswer.typed);
  return {
    prompt,
    ...missedAnswer,
    lefts: await typedLefts(page, missedAnswer.kept),
    start: (await keptFrames(page)).length,
  };
};

// The letters that were right stay where they were typed in every frame
// once the right word stands.
const expectKeptInPlace = async (
  page: Page,
  { lefts, start, later }: Awaited<ReturnType<typeof typeMissed>>,
) => {
  await expect(page.getByText('Noch nicht sicher')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Wird geprüft …' }),
  ).toHaveCount(0);
  await expect
    .poll(async () => (await keptFrames(page)).length)
    .toBeGreaterThan(start + SETTLED_FRAMES);
  const frames = (await keptFrames(page)).slice(start);
  // The first reading is left out. It is taken in the step of a frame in
  // which the engine has built the letters and not yet put them where they
  // were typed, which it does before that frame is drawn.
  for (const [index, frame] of frames.slice(1).entries()) {
    // All of them are seen in every frame.
    expect(frame).toHaveLength(lefts.length);
    for (const [place, left] of frame.entries()) {
      expect(Math.abs(left - (lefts[place] ?? 0))).toBeLessThan(
        index === 0 ? KEPT_AT_FIRST : later,
      );
    }
  }
};

// Writes the answer out and moves on. Returns where it stood and the top
// of its rule.
const writeOut = async (page: Page, right: string) => {
  const copy = page.getByLabel('Schreib die Antwort ab');
  await copy.fill(right);
  const written = await drawnNow(page);
  expect(written).toHaveLength(right.length);
  const rule = await ruleTop(page);
  await copy.press('Enter');
  return { written, rule };
};

test('a missed answer is checked, keeps its right letters where they were typed, and sinks from where it was written out', async ({
  page,
  signUp,
  database,
}) => {
  // The judge holds its verdict on the first answer until the card has been
  // looked at while it waits.
  await judgeRejects('memroy', { held: true });
  await judgeRejects('to go far awoy');
  const member = await signUp({
    courses: [
      dueCourse([
        ['memory', 'Erinnerung'],
        ['to go far away', 'weit weggehen'],
      ]),
    ],
  });
  await openPractice(page, await firstCourseId(database, member), 'Erinnerung');
  await page.evaluate(watchAnswer);
  await page.evaluate(watchKeptLetters);
  const answer = page.getByLabel('Deine Antwort');

  const first = await typeMissed(page);
  await answer.press('Enter');
  // An answer that takes long to check says so, and the card takes nothing
  // more meanwhile.
  await expect(answer).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Wird geprüft …' }),
  ).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Weiß ich nicht' }),
  ).toBeDisabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await releaseJudge('memroy');
  await expectKeptInPlace(page, first);
  // Written out, the answer sinks from where it was written.
  const { written, rule } = await writeOut(page, first.right);
  await expectNextCard(page, first.prompt);
  await expectSinksFrom(page, 1, written, rule);

  const second = await typeMissed(page);
  await answer.press('Enter');
  await expectKeptInPlace(page, second);
  // Both come back in the after-round.
  await writeOut(page, second.right);
  await expect(page.getByText('Nachrunde', { exact: true })).toBeVisible();
});
