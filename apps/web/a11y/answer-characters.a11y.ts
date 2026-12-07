import { expect, test } from '@playwright/test';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('a French answer gets its accents from under the key', async ({
  page,
}) => {
  await page.goto('/?state=french-practice');
  const answer = page.getByLabel('Deine Antwort');
  await expect(answer).toBeFocused();
  const toggle = page.getByRole('button', { name: 'Sonderzeichen' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  const cedilla = page.getByRole('button', { name: 'c mit Cedille' });
  await expect(cedilla).toBeHidden();

  // The characters open under the key, so the line and the key stay put.
  const key = page.getByRole('button', { name: 'Prüfen' });
  const closed = [await answer.boundingBox(), await key.boundingBox()];
  await toggle.click();
  await expect(cedilla).toBeVisible();
  expect([await answer.boundingBox(), await key.boundingBox()]).toEqual(closed);
  const keyBox = await key.boundingBox();
  expect((await cedilla.boundingBox())?.y).toBeGreaterThan(
    (keyBox?.y ?? 0) + (keyBox?.height ?? 0),
  );
  await expect(answer).toBeFocused();
  await answer.pressSequentially('le gar');
  await cedilla.click();
  await expect(answer).toBeFocused();
  await answer.pressSequentially('on');
  await expect(answer).toHaveValue('le garçon');

  await key.click();
  await expect(page.getByText('Richtig')).toBeVisible();
  // A judged answer takes no more characters.
  await expect(page.getByRole('button', { name: 'Sonderzeichen' })).toHaveCount(
    0,
  );
});

test('an English answer offers no special characters', async ({ page }) => {
  await page.goto('/?state=practice-session');
  await expect(page.getByLabel('Deine Antwort')).toBeFocused();
  await expect(page.getByRole('button', { name: 'Sonderzeichen' })).toHaveCount(
    0,
  );
});
