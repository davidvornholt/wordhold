// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { word } from '../src/features/sample-data/content/sample-models';
import { test } from './journey';

// Words drop onto their lines and their rules are drawn as they land. The
// letters move here, so motion stays on until the test asks for less.

// High enough for several rows of the unit's list, which begins far down
// the page, and too low for all of them.
const WINDOW = { width: 1280, height: 1100 };
const typefaceFile = /\.woff2/u;
// The rule is drawn over the whole width of its shelf.
const wholeRule = /^100%/u;
const unitTitle = 'Unit 1 – Am Hafen';

type Arrival = {
  // The row's upper edge in the window when the page opened.
  readonly top: number;
  // In how many frames a letter of the word was still to drop.
  readonly waiting: number;
  // The frame, counted from the first, in which the word's first letter
  // began to drop, or 0 while none has.
  readonly firstShown: number;
};

type RuleFrame = {
  // How many of the title's letters are seen.
  readonly letters: number;
  // How much of the shelf's width its rule is drawn over, from 0 to 1.
  readonly drawn: number;
};

// Notes, in the page, where each row of the list was when it was first seen
// and in which frames a letter of its word was still to drop (__arrivals),
// and every frame of the title's shelf (__ruleFrames).
const watchLetters = (): void => {
  const rows = new Map<number, Arrival>();
  const rules: Array<RuleFrame> = [];
  let frame = 0;
  const watch = () => {
    frame += 1;
    const words = document.querySelectorAll('li button[aria-haspopup]');
    for (const [index, listed] of [...words].entries()) {
      const row = rows.get(index) ?? {
        top: listed.getBoundingClientRect().top,
        waiting: 0,
        firstShown: 0,
      };
      const visibilities = [
        ...listed.querySelectorAll<HTMLElement>('.letter'),
      ].map((letter) => getComputedStyle(letter).visibility);
      const waits = visibilities.includes('hidden');
      const shown =
        row.firstShown === 0 && visibilities.some((seen) => seen !== 'hidden')
          ? frame
          : row.firstShown;
      rows.set(index, {
        ...row,
        waiting: row.waiting + (waits ? 1 : 0),
        firstShown: shown,
      });
    }
    const shelf = document.querySelector<HTMLElement>('h1 .shelf');
    if (shelf) {
      const [length = '0'] = getComputedStyle(shelf).backgroundSize.split(' ');
      const size = Number.parseFloat(length);
      rules.push({
        letters: [...shelf.querySelectorAll<HTMLElement>('.letter')].filter(
          (letter) => getComputedStyle(letter).visibility !== 'hidden',
        ).length,
        drawn: length.endsWith('%')
          ? size / 100
          : size / shelf.getBoundingClientRect().width,
      });
    }
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  Object.defineProperty(globalThis, '__arrivals', {
    get: () => [...rows.values()],
  });
  Object.defineProperty(globalThis, '__ruleFrames', { get: () => rules });
};

const arrivalsOf = (page: Page): Promise<Array<Arrival>> =>
  page.evaluate(() => Reflect.get(globalThis, '__arrivals') as Array<Arrival>);
const ruleFramesOf = (page: Page): Promise<Array<RuleFrame>> =>
  page.evaluate(
    () => Reflect.get(globalThis, '__ruleFrames') as Array<RuleFrame>,
  );

// Until every word that was built stands. A word that drops is built with
// its letters unseen, so none is missed before it begins. A word far down
// the list is built only when it is scrolled to, so only a test that has
// scrolled to the end waits for the whole list.
const allStand = async (page: Page, whole: boolean): Promise<void> => {
  await expect
    .poll(() =>
      page.evaluate((everyWord) => {
        const words = [
          ...document.querySelectorAll('li button[aria-haspopup]'),
        ].map((listed) => [...listed.querySelectorAll<HTMLElement>('.letter')]);
        const built = words.filter((letters) => letters.length > 0);
        return (
          built.length > (everyWord ? words.length - 1 : 0) &&
          built
            .flat()
            .every((letter) => getComputedStyle(letter).visibility !== 'hidden')
        );
      }, whole),
    )
    .toBe(true);
};

// Enough new words that the list runs far below the window.
const harbourWords = [
  ['the harbour', 'der Hafen'],
  ['the ship', 'das Schiff'],
  ['the sailor', 'der Seemann'],
  ['the anchor', 'der Anker'],
  ['the wave', 'die Welle'],
  ['the tide', 'die Gezeiten'],
  ['the lighthouse', 'der Leuchtturm'],
  ['the island', 'die Insel'],
  ['the beach', 'der Strand'],
  ['the shell', 'die Muschel'],
  ['the storm', 'der Sturm'],
  ['the sail', 'das Segel'],
  ['the rope', 'das Seil'],
  ['the gull', 'die Möwe'],
  ['the fisherman', 'der Fischer'],
  ['the net', 'das Netz'],
  ['the boat', 'das Boot'],
  ['the coast', 'die Küste'],
  ['the cliff', 'die Klippe'],
  ['the pier', 'der Steg'],
  ['the crab', 'die Krabbe'],
  ['the sand', 'der Sand'],
  ['the deck', 'das Deck'],
  ['the captain', 'der Kapitän'],
] as const;

test('a unit’s title and words drop in where they are seen and stand at once with less motion', async ({
  page,
  signUp,
}) => {
  await page.setViewportSize(WINDOW);
  await signUp({
    courses: [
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
                name: unitTitle,
                words: harbourWords.map(([target, native]) =>
                  word(target, native, 'unmet'),
                ),
              },
            ],
            words: [],
          },
        ],
      },
    ],
  });
  await page.getByRole('link', { name: 'Englisch', exact: true }).click();
  await page.getByRole('link', { name: 'Green Line 3' }).click();
  await page.getByRole('link', { name: unitTitle }).click();
  const title = page.getByRole('heading', { level: 1, name: unitTitle });
  await expect(title).toBeVisible();
  const unit = page.url();

  // The unit opens anew, watched from its first frame.
  await page.addInitScript(watchLetters);
  await page.goto(unit);
  await allStand(page, false);
  const rows = await arrivalsOf(page);
  const seen = rows.filter((row) => row.top < WINDOW.height);
  const unseen = rows.filter((row) => row.top >= WINDOW.height);
  expect(seen.length).toBeGreaterThan(2);
  expect(unseen.length).toBeGreaterThan(2);
  // The words in the window drop, from the top of the window to its bottom.
  // A longer word takes longer to land, so it is when a word begins to drop
  // that follows the rows.
  for (const [index, row] of seen.entries()) {
    expect(row.waiting).toBeGreaterThan(0);
    expect(row.firstShown).toBeGreaterThanOrEqual(
      seen[index - 1]?.firstShown ?? 0,
    );
  }
  // A word further down is not still arriving when it is scrolled to.
  for (const row of unseen) {
    expect(row.waiting).toBe(0);
  }

  // The rule of the title is drawn as its letters drop in, whole in the
  // end: no rule stands there waiting for its letters, and it grows from
  // the left and never shrinks.
  await expect
    .poll(async () => (await ruleFramesOf(page)).at(-1)?.drawn)
    .toBe(1);
  const frames = await ruleFramesOf(page);
  const waiting = frames.filter((frame) => frame.letters === 0);
  expect(waiting.length).toBeGreaterThan(0);
  for (const frame of waiting) {
    expect(frame.drawn).toBe(0);
  }
  for (const [index, frame] of frames.entries()) {
    expect(frame.drawn).toBeGreaterThanOrEqual(frames[index - 1]?.drawn ?? 0);
  }

  // The letters are built once the typeface has loaded, which takes a while
  // on a first visit. Whether a word drops was settled when the list opened,
  // so a word scrolled to before then stands at once.
  const typeface = Promise.withResolvers<void>();
  let asked = 0;
  await page.route(typefaceFile, async (route) => {
    asked += 1;
    await typeface.promise;
    await route.continue();
  });
  await page.goto(unit, { waitUntil: 'commit' });
  const words = page.locator('li button[aria-haspopup]');
  await expect(words.first()).toBeVisible();
  await expect(words.locator('.letter')).toHaveCount(0);
  await expect.poll(() => asked).toBeGreaterThan(0);
  await words.last().scrollIntoViewIfNeeded();
  await expect(words.last()).toBeInViewport();
  typeface.resolve();
  await allStand(page, true);
  const late = (await arrivalsOf(page)).filter(
    (row) => row.top >= WINDOW.height,
  );
  expect(late.length).toBeGreaterThan(2);
  for (const row of late) {
    expect(row.waiting).toBe(0);
  }
  await page.unrouteAll();

  // With less motion, the rule stands with its word at once.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(unit);
  await expect(title.locator('.letter').first()).toBeVisible();
  await expect(title.locator('.shelf')).toHaveCSS('background-size', wholeRule);
  expect(
    await title
      .locator('.shelf')
      .evaluate((shelf) => shelf.getAnimations().length),
  ).toBe(0);
});

// A shelf that carries several words has no word to grow with: its rule
// comes whole, with the first word that stands on it.
test('the shelf of practised words comes whole with its first word', async ({
  page,
  signUp,
}) => {
  await signUp({
    courses: [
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
                name: unitTitle,
                words: [
                  word('the harbour', 'der Hafen', 'due'),
                  word('the island', 'die Insel', 'due'),
                ],
              },
            ],
            words: [],
          },
        ],
      },
    ],
  });
  await page.getByRole('link', { name: 'Jetzt üben' }).click();
  await page.getByText('Deutsch → Englisch').click();
  await page.getByRole('link', { name: '2 Karten starten' }).click();
  const shelf = page.getByRole('list', { name: 'Geübt', includeHidden: true });
  await expect(shelf).toBeHidden();
  const answer = page.getByLabel('Deine Antwort');
  const question = await page
    .getByRole('heading', { level: 2 })
    .first()
    .textContent();
  await answer.fill(question === 'der Hafen' ? 'the harbour' : 'the island');
  await answer.press('Enter');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(shelf).toBeVisible();
  await expect(shelf).toHaveCSS('background-size', wholeRule);
});
