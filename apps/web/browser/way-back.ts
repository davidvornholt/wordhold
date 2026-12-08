// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import type { Page } from '@playwright/test';

// Counts how often the way back of the screen on show is taken from now on.
// The app moves between screens without loading a page, so a screen still
// on show right after a key cannot tell that the key did nothing: the way
// back may only be on its way. The count can, because it is 0 only if the
// screen's way back was never taken.
export const watchWayBack = (page: Page): Promise<void> =>
  page.evaluate(() => {
    Reflect.set(globalThis, '__wayBackTaken', 0);
    document
      .querySelector('[data-back-link]')
      ?.addEventListener('click', () => {
        Reflect.set(
          globalThis,
          '__wayBackTaken',
          (Reflect.get(globalThis, '__wayBackTaken') as number) + 1,
        );
      });
  });

export const wayBackTaken = (page: Page): Promise<unknown> =>
  page.evaluate(() => Reflect.get(globalThis, '__wayBackTaken'));
