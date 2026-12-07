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

test('the words of a list drop in where they are seen and stand at once elsewhere', async ({
  page,
}) => {
  await page.setViewportSize(WINDOW);
  await page.addInitScript(() => {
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
          waits
            ? { ...row, waiting: row.waiting + 1, lastWaiting: frame }
            : row,
        );
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
    Object.defineProperty(globalThis, '__arrivals', {
      get: () => [...rows.values()],
    });
  });
  await page.goto('/?state=unit-unintroduced');
  const arrivals = () =>
    page.evaluate(
      () => Reflect.get(globalThis, '__arrivals') as Array<Arrival>,
    );
  // Until every word that was built stands. A word that drops is built
  // with its letters unseen, so none is missed before it begins.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const letters = [
          ...document.querySelectorAll<HTMLElement>(
            'li button[aria-haspopup] .letter',
          ),
        ];
        return (
          letters.length > 0 &&
          letters.every(
            (letter) => getComputedStyle(letter).visibility !== 'hidden',
          )
        );
      }),
    )
    .toBe(true);

  const rows = await arrivals();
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
