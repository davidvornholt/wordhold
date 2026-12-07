import { mobileDeviceTag } from '@davidvornholt/a11y-testing/playwright-config';
import { expect, test } from '@playwright/test';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// Playwright's Page type reaches this file only through the test fixtures.
type Page = Parameters<Parameters<typeof test>[2]>[0]['page'];

// Where the card's key stands: the one that checks an answer, or the one
// that moves on once it is judged.
const keyPlace = async (page: Page, name: 'Prüfen' | 'Weiter') => {
  const key = page.getByRole('button', { exact: true, name });
  await expect(key).toBeVisible();
  const box = await key.boundingBox();
  return { left: box?.x, top: box?.y };
};

// A learner answers card after card with the hand on one key and the eyes
// on one line. A verdict says anything from a word to a paragraph, and none
// of it may move the key, on a desk or on a phone.
test('the key of a word card keeps its place through right and missed answers', {
  tag: mobileDeviceTag,
}, async ({ page }) => {
  await page.goto('/?state=practice-session&audio=true');
  const answer = page.getByLabel('Deine Antwort');
  const open = await keyPlace(page, 'Prüfen');

  // A right answer, with the word to hear and a sentence.
  await answer.fill('memory');
  await answer.press('Enter');
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  await expect(
    page.getByText('This memory still makes me smile.'),
  ).toBeVisible();
  expect(await keyPlace(page, 'Weiter')).toEqual(open);
  await page.getByRole('button', { exact: true, name: 'Weiter' }).click();

  // A missed answer, which is written out, first wrongly.
  await expect(
    page.getByRole('heading', { level: 2, name: 'Ferien' }),
  ).toBeVisible();
  expect(await keyPlace(page, 'Prüfen')).toEqual(open);
  await answer.fill('holidai');
  await answer.press('Enter');
  const copy = page.getByLabel('Schreib die Antwort ab');
  await expect(
    page.getByText('Einmal abschreiben, dann geht es weiter.'),
  ).toBeVisible();
  expect(await keyPlace(page, 'Weiter')).toEqual(open);
  await copy.fill('holidae');
  await copy.press('Enter');
  await expect(
    page.getByText('Noch nicht ganz. Schreib die Vokabel genau so ab.'),
  ).toBeVisible();
  expect(await keyPlace(page, 'Weiter')).toEqual(open);

  // Then rightly, which frees the key, and on to the next word.
  await copy.fill('holiday');
  await expect(
    page.getByRole('button', { exact: true, name: 'Weiter' }),
  ).toBeEnabled();
  expect(await keyPlace(page, 'Weiter')).toEqual(open);
  await copy.press('Enter');
  await expect(
    page.getByRole('heading', { level: 2, name: 'Reise' }),
  ).toBeVisible();
  expect(await keyPlace(page, 'Prüfen')).toEqual(open);
});

// An answer just as the book has it, with no sentence to show, leaves
// nothing to say under the key, so nothing there may take up room.
test('a verdict with nothing more to say leaves no gap under the key', {
  tag: mobileDeviceTag,
}, async ({ page }) => {
  await page.goto('/?state=practice-session');
  const answer = page.getByLabel('Deine Antwort');
  await answer.fill('memory');
  await answer.press('Enter');
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  const key = page.getByRole('button', { exact: true, name: 'Weiter' });
  const column = key.locator(
    'xpath=ancestor::*[contains(@class,"gap-y-5")][1]',
  );
  const keyBox = await key.boundingBox();
  const columnBox = await column.boundingBox();
  expect((columnBox?.y ?? 0) + (columnBox?.height ?? 0)).toBe(
    (keyBox?.y ?? 0) + (keyBox?.height ?? 0),
  );
});

// The same card with more and more to say about the answer: nothing, an
// explanation, and the book's word with a note on the difference.
test('the key of a word card stands in one place however much the verdict says', {
  tag: mobileDeviceTag,
}, async ({ page }) => {
  await page.goto('/?state=practice');
  const open = await keyPlace(page, 'Prüfen');

  await page.goto('/?state=practice-feedback');
  await expect(page.getByText('Das bedeutet etwas anderes.')).toBeVisible();
  expect(await keyPlace(page, 'Weiter')).toEqual(open);

  await page.goto('/?state=practice-feedback-alternative');
  await expect(page.getByText('Im Buch:')).toBeVisible();
  await expect(
    page.getByText('Deine Antwort wurde als gültige Alternative gespeichert.'),
  ).toBeVisible();
  expect(await keyPlace(page, 'Weiter')).toEqual(open);
});

test('the key of a word card keeps its place under a note on spelling', {
  tag: mobileDeviceTag,
}, async ({ page }) => {
  await page.goto('/?state=practice&pitfalls=true');
  const answer = page.getByLabel('Deine Antwort');
  const open = await keyPlace(page, 'Prüfen');
  await answer.fill('adolescent');
  await answer.press('Enter');
  await expect(page.getByText('Stolperstelle')).toBeVisible();
  expect(await keyPlace(page, 'Weiter')).toEqual(open);
});

// Before a test, a translation in other words than the book's leaves the
// card open for another try. The notice that says so comes while the
// learner is still answering, so it stands under the key.
test('the key keeps its place when an answer in other words leaves the card open', {
  tag: mobileDeviceTag,
}, async ({ page }) => {
  await page.goto('/?state=practice-other-wording');
  const answer = page.getByLabel('Deine Antwort');
  const open = await keyPlace(page, 'Prüfen');

  await answer.fill('centrarse en algo');
  await answer.press('Enter');
  await expect(
    page.getByText('Deine Antwort: centrarse en algo'),
  ).toBeVisible();
  expect(await keyPlace(page, 'Prüfen')).toEqual(open);

  // A word the course teaches elsewhere adds a line on where.
  await answer.fill('concentrarse en algo');
  await answer.press('Enter');
  await expect(
    page.getByText('Deine Antwort: concentrarse en algo'),
  ).toBeVisible();
  expect(await keyPlace(page, 'Prüfen')).toEqual(open);
});

test('the key keeps its place when an answer could not be checked', {
  tag: mobileDeviceTag,
}, async ({ page }) => {
  await page.goto('/?state=practice-deferred');
  const open = await keyPlace(page, 'Prüfen');
  await page.getByLabel('Deine Antwort').fill('first answer');
  await page.getByRole('button', { exact: true, name: 'Prüfen' }).click();
  await page.getByRole('button', { name: 'Reject submission' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(await keyPlace(page, 'Prüfen')).toEqual(open);
});

// A browser lays everything out in steps of a 64th of a pixel, and a line
// whose letters were set smaller to fit a long answer may land a step or
// two apart from the line it was typed on.
const LAYOUT_STEPS = 0.05;

const expectSamePlace = (
  place: { readonly left?: number; readonly top?: number },
  open: { readonly left?: number; readonly top?: number },
): void => {
  expect(place.left).toBe(open.left);
  expect(Math.abs((place.top ?? 0) - (open.top ?? 0))).toBeLessThan(
    LAYOUT_STEPS,
  );
};

// A phrase that fits its line while it is typed stays on it once it is
// judged, and a long attempt at a missed word is cut short beside the
// verdict rather than given a line of its own. Three things may still move
// the key down: an answer too long for the line even at its smallest size,
// which scrolls while it is typed and is then set as text; a missed phrase
// longer than a phone's line holds in standing letters, which is copied in
// a field that wraps and whose attempt shows in full; and a verdict whose
// own words need a second line, such as the note on an extra exercise on a
// narrow phone.
test('the key keeps its place under a long answer that fits its line', {
  tag: mobileDeviceTag,
}, async ({ page }) => {
  await page.goto(
    `/?state=practice-session&words=${encodeURIComponent('the day after tomorrow|holiday')}`,
  );
  const answer = page.getByLabel('Deine Antwort');
  const open = await keyPlace(page, 'Prüfen');
  await answer.fill('the day after tomorrow');
  await answer.press('Enter');
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  expectSamePlace(await keyPlace(page, 'Weiter'), open);
  await page.getByRole('button', { exact: true, name: 'Weiter' }).click();

  await expect(
    page.getByRole('heading', { level: 2, name: 'Wort 2' }),
  ).toBeVisible();
  await answer.fill('the long summer holidays in the south of France');
  await answer.press('Enter');
  await expect(page.getByText('Noch nicht sicher')).toBeVisible();
  expectSamePlace(await keyPlace(page, 'Weiter'), open);
});

// Phones a little narrower than the one the device tests run on, and a
// phrase that fits their lines at the lines' smallest size, on the
// narrower one with less than two pixels to spare.
const NARROW_PHONES = [390, 378];
const NARROW_FIT = 'to take something into consideration';

for (const width of NARROW_PHONES) {
  test(`the key keeps its place under an answer that only just fits a line ${width} px wide`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(
      `/?state=practice-session&words=${encodeURIComponent(`${NARROW_FIT}|holiday`)}`,
    );
    const answer = page.getByLabel('Deine Antwort');
    const open = await keyPlace(page, 'Prüfen');
    await answer.fill(NARROW_FIT);
    // It fits: the field did not scroll.
    expect(
      await answer.evaluate(
        (field: HTMLInputElement) => field.scrollWidth <= field.clientWidth,
      ),
    ).toBe(true);
    await answer.press('Enter');
    await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
    expectSamePlace(await keyPlace(page, 'Weiter'), open);
  });
}
