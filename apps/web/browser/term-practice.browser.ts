import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import type { SampleCourse } from '../src/features/sample-data/content/sample-models';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { modelAnswers } from './fake-providers/script';
import { test } from './journey';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const definition =
  'Ein Stoff, der die Aktivierungsenergie einer Reaktion senkt und dabei nicht verbraucht wird.\nBeispiel: Platin im Abgaskatalysator.';
const keyPoints = [
  'Ein Katalysator ist ein Stoff.',
  'Er senkt die Aktivierungsenergie einer Reaktion.',
  'Er wird bei der Reaktion nicht verbraucht.',
];
const slippedCopy = definition.replace('senkt', 'erhöht');
const slipNamed = 'Noch nicht ganz: Das 8. Wort ist „senkt“, nicht „erhöht“.';
// innerText keeps a line break only where the page shows one.
const secondLine = 'Beispiel: Platin im Abgaskatalysator.';
// The answer the fake model judges; only this file's request contains it.
const givenAnswer = 'Ein Stoff, der die Aktivierungsenergie herabsetzt.';
// How soon after the key the wait for a definition's check is said, in
// milliseconds: within a few frames, long before a wait is shown that may
// be over at once.
const SAID_WITHIN = 100;
// How long the model takes to read the definition.
const JUDGE_DELAY = 600;
// The longest line of a definition in pixels (44rem), and about the height
// of one.
const WIDEST_LINE = 704;
const ONE_LINE = 32;

// Subjects whose failed terms the overview lists, one sitting each. (A word
// would be left out while both its sides are asked today.)
const fragileSubject = (
  name: string,
  term: string,
  meaning: string,
): SampleCourse => ({
  kind: 'terms',
  name,
  terms: [
    { term, definition: meaning, keyPoints: [meaning], progress: 'fragile' },
  ],
});

// The overview names a failed term, never its definition, and offers one
// sitting per course.
const checkFailedTerms = async (page: Page) => {
  const fragile = page.getByRole('list').filter({ hasText: 'Osmose' });
  await expect(fragile.getByRole('listitem')).toHaveCount(2);
  await expect(fragile).toContainText('Impuls');
  await expect(fragile.getByText('halbdurchlässige')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Biologie üben · 1 Begriff' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Physik üben · 1 Begriff' }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

// The learning pass shows the definition to copy and keeps a slipped copy.
const learnTerm = async (page: Page) => {
  await page.getByRole('link', { name: '1 Begriff kennenlernen' }).click();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Katalysator' }),
  ).toBeVisible();
  await expect(page.getByText('0 von 1 Begriff kennengelernt')).toBeVisible();
  await expect(page.getByText(secondLine)).toHaveJSProperty(
    'innerText',
    definition,
  );
  const copy = page.getByLabel('Schreib die Definition ab');
  await expect(copy).toBeFocused();
  await expect(copy).toHaveAccessibleDescription(`Katalysator ${definition}`);
  await copy.press('Enter');
  await expect(page.getByText('Noch nicht ganz')).toHaveCount(0);
  await copy.fill(slippedCopy);
  await copy.press('Enter');
  await expect(page.getByText(slipNamed)).toBeVisible();
  await expect(copy).toHaveValue(slippedCopy);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await copy.fill(definition);
  await copy.press('Enter');
  await expect(
    page.getByRole('heading', { name: '1 Begriff kennengelernt' }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

// The special characters write a formula at the cursor, and the palette
// stays open on the next visit.
const writeFormula = async (page: Page) => {
  const answer = page.getByLabel('Deine Antwort');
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
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('group', { name: 'Tiefgestellt' })).toBeVisible();
};

// Records when Enter is pressed and when the key first says that the
// answer is being checked.
const timeTheKey = (page: Page) =>
  page
    .locator('form')
    .first()
    .evaluate((form) => {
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

const keyTimes = (page: Page) =>
  page.evaluate(
    () =>
      Reflect.get(globalThis, '__keyTimes') as {
        pressed: number;
        said: number;
      },
  );

// A definition is written on a rule no longer than a line that reads well,
// is checked by the model, and comes back with the key point it missed.
const answerWithDefinition = async (page: Page) => {
  const answer = page.getByLabel('Deine Antwort');
  await page.setViewportSize({ width: 1680, height: 1050 });
  await answer.fill(`${definition} ${definition}`);
  const box = await answer.boundingBox();
  expect(box?.width).toBeLessThanOrEqual(WIDEST_LINE);
  expect(box?.height).toBeGreaterThan(2 * ONE_LINE);
  await page.setViewportSize({ width: 1280, height: 720 });

  // Enter in an empty field does nothing, as in the one-line field.
  await answer.fill('');
  await answer.press('Enter');
  await expect(page.getByText('Noch nicht sicher')).toHaveCount(0);
  await expect(answer).toBeFocused();

  // The key says from the first moment that the definition is being
  // checked; left as it is while the model reads, it would look as if it
  // had not been taken. The definition field wraps, but Enter submits.
  await answer.fill(givenAnswer);
  await timeTheKey(page);
  await answer.press('Enter');
  await expect(
    page.getByRole('button', { name: 'Wird geprüft …' }),
  ).toBeDisabled();
  const times = await keyTimes(page);
  expect(times.said - times.pressed).toBeLessThan(SAID_WITHIN);

  await expect(page.getByText('Noch nicht sicher')).toBeVisible();
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Fehlt:' }),
  ).toHaveText('Fehlt: Er wird bei der Reaktion nicht verbraucht.');
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Genannt:' }),
  ).toHaveCount(2);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
};

// The definition to copy stands above the field and describes it, and a
// slipped copy is kept.
const copyDefinition = async (page: Page) => {
  const retype = page.getByLabel('Schreib die Antwort ab');
  await expect(retype).toBeFocused();
  await expect(page.getByText(secondLine)).toHaveJSProperty(
    'innerText',
    definition,
  );
  await expect(retype).toHaveAccessibleDescription(`Katalysator ${definition}`);
  await retype.fill(slippedCopy);
  await retype.press('Enter');
  await expect(page.getByText(slipNamed)).toBeVisible();
  await expect(retype).toHaveValue(slippedCopy);
  // The line keeps the warning color, so the focus has to show another way.
  await expect(retype).toBeFocused();
  await expect(retype).not.toHaveCSS('box-shadow', 'none');
  await retype.blur();
  await expect(retype).toHaveCSS('box-shadow', 'none');
  await retype.focus();
  await retype.fill(definition);
  await retype.press('Enter');
  await expect(retype).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

test('a term is learned, practised and judged by its key points', async ({
  page,
  signUp,
}) => {
  await signUp({
    courses: [
      fragileSubject(
        'Biologie',
        'Osmose',
        'Wanderung von Wasser durch eine halbdurchlässige Wand.',
      ),
      fragileSubject(
        'Physik',
        'Impuls',
        'Produkt aus Masse und Geschwindigkeit.',
      ),
      {
        kind: 'terms',
        name: 'Chemie',
        terms: [
          { term: 'Katalysator', definition, keyPoints, progress: 'unmet' },
        ],
      },
    ],
  });
  await modelAnswers(
    givenAnswer,
    {
      keyPoints: [
        { covered: true, note: null },
        { covered: true, note: null },
        { covered: false, note: 'Fehlt.' },
      ],
      accuracy: { ok: true, note: null },
      explanation:
        'Du beschreibst die Wirkung richtig, aber nicht, dass der Stoff erhalten bleibt.',
    },
    { delayMs: JUDGE_DELAY },
  );
  await checkFailedTerms(page);

  await page.getByRole('link', { exact: true, name: 'Chemie' }).click();
  await expect(
    page.getByRole('heading', { exact: true, level: 2, name: 'Begriffe' }),
  ).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await learnTerm(page);

  await page.getByRole('link', { name: 'Jetzt üben' }).click();
  await expect(page.getByText('Erkläre den Begriff')).toBeVisible();
  await expect(page.getByLabel('Deine Antwort')).toBeFocused();
  // Only texts are dictated.
  await expect(page.getByRole('button', { name: 'Diktieren' })).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await writeFormula(page);
  await answerWithDefinition(page);
  await copyDefinition(page);
});
