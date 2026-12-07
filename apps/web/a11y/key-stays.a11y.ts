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
