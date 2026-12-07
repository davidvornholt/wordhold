import { expect, test } from '@playwright/test';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const definition =
  'Ein Stoff, der die Aktivierungsenergie einer Reaktion senkt und dabei nicht verbraucht wird.\nBeispiel: Platin im Abgaskatalysator.';
const slippedCopy = definition.replace('senkt', 'erhöht');
// How soon after the key the wait for a definition's check is said, in
// milliseconds: within a few frames, long before a wait is shown that may
// be over at once.
const SAID_WITHIN = 100;
// The longest line of a definition in pixels (44rem), and about the height
// of one.
const WIDEST_LINE = 704;
const ONE_LINE = 32;
// innerText keeps a line break only where the page shows one.
const secondLine = 'Beispiel: Platin im Abgaskatalysator.';

test('a definition names the missed key point and keeps a slipped copy', async ({
  page,
}) => {
  await page.goto('/?state=terms-practice');
  await expect(page.getByText('Erkläre den Begriff')).toBeVisible();
  const answer = page.getByLabel('Deine Antwort');
  await expect(answer).toBeFocused();
  // Enter in an empty field does nothing, as in the one-line field.
  await answer.press('Enter');
  await expect(page.getByText('Noch nicht sicher')).toHaveCount(0);
  await expect(answer).toBeFocused();
  await answer.fill('Ein Stoff, der die Aktivierungsenergie senkt.');
  // The definition field wraps, but Enter still submits.
  await answer.press('Enter');

  await expect(
    page.getByRole('listitem').filter({ hasText: 'Fehlt:' }),
  ).toHaveText('Fehlt: Er wird bei der Reaktion nicht verbraucht.');
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Genannt:' }),
  ).toHaveCount(2);

  // The definition to copy stands above the field and describes it.
  const retype = page.getByLabel('Schreib die Antwort ab');
  await expect(retype).toBeFocused();
  await expect(page.getByText(secondLine)).toHaveJSProperty(
    'innerText',
    definition,
  );
  await expect(retype).toHaveAccessibleDescription(`Katalysator ${definition}`);
  await retype.fill(slippedCopy);
  await retype.press('Enter');
  await expect(
    page.getByText('Noch nicht ganz: Das 8. Wort ist „senkt“, nicht „erhöht“.'),
  ).toBeVisible();
  await expect(retype).toHaveValue(slippedCopy);
  // The line keeps the warning color, so the focus has to show another way.
  await expect(retype).toBeFocused();
  await expect(retype).not.toHaveCSS('box-shadow', 'none');
  await retype.blur();
  await expect(retype).toHaveCSS('box-shadow', 'none');
  await retype.focus();

  await retype.fill(definition);
  await retype.press('Enter');
  await expect(page.locator('body')).toHaveAttribute(
    'data-fixture',
    'practice-empty',
  );
});

test('the learning pass shows a definition to copy and keeps a slipped copy', async ({
  page,
}) => {
  await page.goto('/?state=terms-learn');
  await expect(
    page.getByRole('heading', { level: 2, name: 'Katalysator' }),
  ).toBeVisible();
  await expect(page.getByText('0 von 1 Begriff kennengelernt')).toBeVisible();
  await expect(page.getByText(secondLine)).toHaveJSProperty(
    'innerText',
    definition,
  );
  const field = page.getByLabel('Schreib die Definition ab');
  await expect(field).toBeFocused();
  await expect(field).toHaveAccessibleDescription(`Katalysator ${definition}`);
  await field.press('Enter');
  await expect(page.getByText('Noch nicht ganz')).toHaveCount(0);

  await field.fill(slippedCopy);
  await field.press('Enter');
  await expect(
    page.getByText('Noch nicht ganz: Das 8. Wort ist „senkt“, nicht „erhöht“.'),
  ).toBeVisible();
  await expect(field).toHaveValue(slippedCopy);

  await field.fill(definition);
  await field.press('Enter');
  await expect(
    page.getByRole('heading', {
      name: '1 Begriff kennengelernt',
    }),
  ).toBeVisible();
});

test('the special characters write a formula at the cursor', async ({
  page,
}) => {
  await page.goto('/?state=terms-practice');
  const answer = page.getByLabel('Deine Antwort');
  await expect(answer).toBeFocused();
  const toggle = page.getByRole('button', { name: 'Sonderzeichen' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('group', { name: 'Tiefgestellt' })).toBeHidden();

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(answer).toBeFocused();
  await answer.pressSequentially('HO');
  await answer.press('ArrowLeft');
  await page.getByRole('button', { name: 'tiefgestellt 2' }).click();
  await expect(answer).toBeFocused();
  await answer.press('End');
  await page.getByRole('button', { name: 'hochgestellt plus' }).click();
  await expect(answer).toHaveValue('H₂O⁺');

  // A keyboard user stays on the palette to add several characters.
  const minus = page.getByRole('button', { name: 'hochgestellt minus' });
  await minus.focus();
  await minus.press('Enter');
  await expect(minus).toBeFocused();
  await expect(answer).toHaveValue('H₂O⁺⁻');

  // The palette stays open on the next visit.
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Sonderzeichen' }),
  ).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('group', { name: 'Tiefgestellt' })).toBeVisible();
});

// The fixture keeps the verdict back for a moment, as a model that reads a
// definition does. Left as it is for the first moments, the key would look
// as if it had not been taken.
test('the key says from the first moment that a definition is being checked', async ({
  page,
}) => {
  await page.goto('/?state=terms-practice&latency=600');
  const answer = page.getByLabel('Deine Antwort');
  await answer.fill('Ein Stoff, der die Aktivierungsenergie senkt.');
  // When Enter is pressed, and when the key first says what it waits for.
  await page.locator('form').evaluate((form) => {
    const times: { pressed?: number; said?: number } = {};
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Enter') {
          times.pressed ??= performance.now();
        }
      },
      true,
    );
    new MutationObserver(() => {
      const key = form.querySelector('button[type="submit"]');
      if (key?.textContent?.includes('Wird geprüft')) {
        times.said ??= performance.now();
      }
    }).observe(form, { characterData: true, childList: true, subtree: true });
    Object.defineProperty(globalThis, '__keyTimes', { get: () => times });
  });

  await answer.press('Enter');
  await expect(
    page.getByRole('button', { name: 'Wird geprüft …' }),
  ).toBeDisabled();
  const times = await page.evaluate(
    () =>
      Reflect.get(globalThis, '__keyTimes') as {
        pressed: number;
        said: number;
      },
  );
  expect(times.said - times.pressed).toBeLessThan(SAID_WITHIN);
  await expect(page.getByText('Noch nicht sicher')).toBeVisible();
});

test('a definition is written on a rule no longer than a line that reads well', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1680, height: 1050 });
  await page.goto('/?state=terms-practice');
  const answer = page.getByLabel('Deine Antwort');
  await answer.fill(`${definition} ${definition}`);
  const box = await answer.boundingBox();
  expect(box?.width).toBeLessThanOrEqual(WIDEST_LINE);
  // The text wraps within it.
  expect(box?.height).toBeGreaterThan(2 * ONE_LINE);
});
