import { expect, test } from '@playwright/test';

// The words of a list drop onto their lines when the list opens. The
// letters move here, so motion stays on.

type Arrival = {
  // The row's upper edge in the window when the page opened.
  readonly top: number;
  // In how many frames a letter of the word was still to drop, and the
  // last of those frames, counted from the first.
  readonly waiting: number;
  readonly lastWaiting: number;
};

// High enough for several rows of the unit's list, which begins far down
// the page, and too low for all of them.
const WINDOW = { width: 1280, height: 1100 };
const typefaceFile = /\.woff2/u;

// Notes, in the page, where each row was when it was first seen and in
// which frames a letter of its word was still to drop (__arrivals).
const watchArrivals = (): void => {
  const rows = new Map<number, Arrival>();
  let frame = 0;
  const watch = () => {
    frame += 1;
    const words = document.querySelectorAll('li button[aria-haspopup]');
    for (const [index, word] of [...words].entries()) {
      const row = rows.get(index) ?? {
        top: word.getBoundingClientRect().top,
        waiting: 0,
        lastWaiting: 0,
      };
      const waits = [...word.querySelectorAll<HTMLElement>('.letter')].some(
        (letter) => getComputedStyle(letter).visibility === 'hidden',
      );
      rows.set(
        index,
        waits ? { ...row, waiting: row.waiting + 1, lastWaiting: frame } : row,
      );
    }
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  Object.defineProperty(globalThis, '__arrivals', {
    get: () => [...rows.values()],
  });
};

type Page = Parameters<Parameters<typeof test>[2]>[0]['page'];

const arrivalsOf = (page: Page): Promise<Array<Arrival>> =>
  page.evaluate(() => Reflect.get(globalThis, '__arrivals') as Array<Arrival>);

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
        ].map((word) => [...word.querySelectorAll<HTMLElement>('.letter')]);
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

test('the words of a list drop in where they are seen and stand at once elsewhere', async ({
  page,
}) => {
  await page.setViewportSize(WINDOW);
  await page.addInitScript(watchArrivals);
  await page.goto('/?state=unit-unintroduced');
  await allStand(page, false);

  const rows = await arrivalsOf(page);
  const seen = rows.filter((row) => row.top < WINDOW.height);
  const unseen = rows.filter((row) => row.top >= WINDOW.height);
  expect(seen.length).toBeGreaterThan(2);
  expect(unseen.length).toBeGreaterThan(2);
  // The words in the window drop, from the top of the window to its bottom.
  for (const [index, row] of seen.entries()) {
    expect(row.waiting).toBeGreaterThan(0);
    expect(row.lastWaiting).toBeGreaterThanOrEqual(
      seen[index - 1]?.lastWaiting ?? 0,
    );
  }
  // A word further down is not still arriving when it is scrolled to.
  for (const row of unseen) {
    expect(row.waiting).toBe(0);
  }
});

// The letters are built once the typeface has loaded, which takes a while
// on a first visit. Whether a word drops was settled when the list opened.
test('a word scrolled to before the typeface has loaded stands at once', async ({
  page,
}) => {
  await page.setViewportSize(WINDOW);
  await page.addInitScript(watchArrivals);
  // The typeface is held back until it is let go.
  const typeface = Promise.withResolvers<void>();
  let asked = 0;
  await page.route(typefaceFile, async (route) => {
    asked += 1;
    await typeface.promise;
    await route.continue();
  });
  await page.goto('/?state=unit-unintroduced');
  const words = page.locator('li button[aria-haspopup]');
  await expect(words.first()).toBeVisible();
  await expect(words.locator('.letter')).toHaveCount(0);
  await expect.poll(() => asked).toBeGreaterThan(0);
  await words.last().scrollIntoViewIfNeeded();
  await expect(words.last()).toBeInViewport();

  typeface.resolve();
  await allStand(page, true);
  const unseen = (await arrivalsOf(page)).filter(
    (row) => row.top >= WINDOW.height,
  );
  expect(unseen.length).toBeGreaterThan(2);
  for (const row of unseen) {
    expect(row.waiting).toBe(0);
  }
});
