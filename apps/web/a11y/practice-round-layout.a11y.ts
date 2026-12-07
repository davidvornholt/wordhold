import { expect, test } from '@playwright/test';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// What stands around the card of a practice round, and that it stays where
// it is from one step of a card to the next.

type Page = Parameters<Parameters<typeof test>[2]>[0]['page'];

// How much of the bar each of its stretches takes, in cards.
const barShares = (page: Page) =>
  page
    .locator('[data-stretch]')
    .evaluateAll((stretches) =>
      Object.fromEntries(
        stretches.map((stretch) => [
          stretch.getAttribute('data-stretch'),
          Number(getComputedStyle(stretch).flexGrow),
        ]),
      ),
    );

const missCard = async (page: Page, right: string) => {
  await page.getByLabel('Deine Antwort').fill('wrong');
  await page.getByRole('button', { name: 'Prüfen' }).click();
  await expect(page.getByText('Noch nicht sicher')).toBeVisible();
  await page.getByLabel('Schreib die Antwort ab').fill(right);
};

test('the bar at the top fills as the round goes on', async ({ page }) => {
  await page.goto('/?state=practice-session');
  const answer = page.getByLabel('Deine Antwort');
  // In words for assistive technology, and as a bar for everyone else.
  await expect(page.getByText('0 von 2 Karten bearbeitet')).toBeVisible();
  expect(await barShares(page)).toEqual({ done: 0, again: 0, open: 2 });

  await missCard(page, 'memory');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(answer).toBeFocused();
  // A missed card is asked, but not done with: its stretch is broken.
  expect(await barShares(page)).toEqual({ done: 0, again: 1, open: 1 });

  await answer.fill('holiday');
  await answer.press('Enter');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByText('Nachrunde', { exact: true })).toBeVisible();
  expect(await barShares(page)).toEqual({ done: 1, again: 1, open: 0 });

  // The stretches are as wide as their shares.
  const widths = await page
    .locator('[data-stretch]')
    .evaluateAll((stretches) =>
      stretches.map((stretch) => stretch.getBoundingClientRect().width),
    );
  expect(widths[0]).toBeGreaterThan(0);
  expect(widths[0]).toBeCloseTo(widths[1] ?? 0, 0);
  expect(widths[2]).toBe(0);
});

test('the key keeps its place from the answer to the verdict', async ({
  page,
}) => {
  await page.goto('/?state=practice-session');
  const answer = page.getByLabel('Deine Antwort');
  const key = page.locator('button[type="submit"]');
  const rule = page.locator('.word-line-rule');
  await expect(answer).toBeFocused();
  const before = [await key.boundingBox(), await rule.boundingBox()].map(
    (box) => box?.y,
  );

  // A missed word is written out on the line it was answered on, and its
  // verdict takes the row kept free under the line.
  await missCard(page, 'memory');
  const next = page.getByRole('button', { name: 'Weiter' });
  await expect(next).toBeEnabled();
  expect(
    [await key.boundingBox(), await rule.boundingBox()].map((box) => box?.y),
  ).toEqual(before);
  await next.click();

  // A right word stands on that line, with its verdict in the same row.
  await answer.fill('holiday');
  await answer.press('Enter');
  await expect(page.getByText('Richtig')).toBeVisible();
  expect((await key.boundingBox())?.y).toBe(before[0]);
});

test('the practised words stand under their label from the left edge', async ({
  page,
}) => {
  await page.goto('/?state=practice-session');
  const answer = page.getByLabel('Deine Antwort');
  // A shelf nothing stands on yet is not shown, but keeps its room, so the
  // card stays where it is when the first word comes.
  const shelf = page.getByRole('list', { name: 'Geübt', includeHidden: true });
  await expect(shelf).toBeHidden();
  await expect(page.getByText('Geübt', { exact: true })).toBeHidden();
  const empty = await shelf.boundingBox();
  const cardBefore = await page
    .getByRole('heading', { level: 2 })
    .boundingBox();

  await answer.fill('memory');
  await answer.press('Enter');
  await page.getByRole('button', { name: 'Weiter' }).click();
  const practised = shelf.getByRole('listitem');
  await expect(practised).toHaveCount(1);
  await expect(shelf).toBeVisible();
  expect((await shelf.boundingBox())?.y).toBe(empty?.y);
  expect((await page.getByRole('heading', { level: 2 }).boundingBox())?.y).toBe(
    cardBefore?.y,
  );
  await expect(practised).toContainText('memory');

  // The label stands over the shelf, and the first word under the label's
  // first letter, where the word asked for and the line begin.
  const label = await page.getByText('Geübt', { exact: true }).boundingBox();
  const word = await practised.first().boundingBox();
  const prompt = await page.getByRole('heading', { level: 2 }).boundingBox();
  expect(word?.x).toBe(label?.x);
  expect(word?.x).toBe(prompt?.x);
  expect(word?.y).toBeGreaterThan((label?.y ?? 0) + (label?.height ?? 0) - 1);
});

test('a word that is asked once more stays off the shelf until then', async ({
  page,
}) => {
  await page.goto('/?state=practice-session');
  const answer = page.getByLabel('Deine Antwort');
  const practised = page
    .getByRole('list', { name: 'Geübt' })
    .getByRole('listitem');

  await missCard(page, 'memory');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(answer).toBeFocused();
  // The missed word comes back in the after-round, so the shelf may not
  // show its answer meanwhile.
  await expect(practised).toHaveCount(0);

  await answer.fill('holiday');
  await answer.press('Enter');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByText('Nachrunde', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2 })).toContainText(
    'Erinnerung',
  );
  await expect(practised).toHaveCount(1);
  await expect(practised).toContainText('holiday');
  await expect(page.locator('main')).not.toContainText('memory');

  // Once it is answered, the summary names both words.
  await answer.fill('memory');
  await answer.press('Enter');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByText('memory').first()).toBeAttached();
  await expect(page.getByText('holiday').first()).toBeAttached();
});
