// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Locator and Page through playwright/test, a chain Biome does not follow.
import { expect, type Locator, type Page } from '@playwright/test';

// The verification workbench at the widths where its layout changes: the
// photograph above the entries on a phone and up to the reader breakpoint,
// side by side from 1280 pixels.

const phoneWidth = 375;
const beforeReaderBreakpoint = 1023;
const atReaderBreakpoint = 1024;
const wideWidth = 1280;
const viewportHeight = 900;
const minimumPaneGap = 23;
const minimumWidePaneWidth = 580;
const tolerance = 1;

const box = async (locator: Locator) => {
  const bounds = await locator.boundingBox();
  if (bounds === null) {
    throw new Error('The verification pane has no layout box.');
  }
  return bounds;
};

const panes = async (page: Page) => ({
  image: await box(page.locator('.verification-image-pane')),
  form: await box(page.locator('.verification-form-pane')),
});

const fitsTheWidth = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth ===
      document.documentElement.clientWidth,
  );

// Stacked: the form starts below the photograph, nothing scrolls sideways.
// Returns the photograph's width.
const expectStacked = async (page: Page, width: number) => {
  await page.setViewportSize({ width, height: viewportHeight });
  const { image, form } = await panes(page);
  expect(form.y).toBeGreaterThanOrEqual(
    image.y + image.height + minimumPaneGap,
  );
  expect(await fitsTheWidth(page)).toBe(true);
  return image.width;
};

// Checks the workbench a page of vocabulary is on, then restores the window.
export const expectWorkbenchLayouts = async (
  page: Page,
  submitLabel: string,
): Promise<void> => {
  const original = page.viewportSize();

  await expectStacked(page, phoneWidth);
  const { form } = await panes(page);
  for (const name of ['Eintrag hinzufügen', submitLabel]) {
    const key = await box(page.getByRole('button', { name, exact: true }));
    expect(key.x + key.width).toBeLessThanOrEqual(
      form.x + form.width + tolerance,
    );
  }
  const photograph = await box(
    page.getByRole('img', { name: 'Fotografierte Vokabelseite' }),
  );
  expect(photograph.height).toBeGreaterThan(photograph.width);

  // The photograph does not shrink where the reader layout begins.
  const before = await expectStacked(page, beforeReaderBreakpoint);
  const after = await expectStacked(page, atReaderBreakpoint);
  expect(Math.abs(before - after)).toBeLessThanOrEqual(tolerance);

  await page.setViewportSize({ width: wideWidth, height: viewportHeight });
  const wide = await panes(page);
  expect(wide.form.x).toBeGreaterThanOrEqual(
    wide.image.x + wide.image.width + minimumPaneGap,
  );
  expect(wide.image.width).toBeGreaterThanOrEqual(minimumWidePaneWidth);
  expect(wide.form.width).toBeGreaterThanOrEqual(minimumWidePaneWidth);
  expect(await fitsTheWidth(page)).toBe(true);

  if (original !== null) {
    await page.setViewportSize(original);
  }
};
