import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { failOnPageErrors } from '@davidvornholt/browser-testing/page-errors';
import { expect } from '@playwright/test';
import { word } from '../src/features/sample-data/content/sample-models';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { follow, openCourse } from './course-library';
import { modelAnswers } from './fake-providers/script';
import { test } from './journey';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('suggested synonyms and antonyms fill open lists and are saved after review', async ({
  page,
  signUp,
}) => {
  await signUp({
    courses: [
      {
        kind: 'language',
        name: 'Englisch',
        targetLanguage: 'en',
        practisesRelatedWords: true,
        books: [
          {
            name: 'Green Line 3',
            units: [
              {
                name: 'Unit 9 – Feelings',
                words: [
                  word('belligerent', 'streitlustig', 'known'),
                  word('brave', 'mutig', 'known', {
                    related: {
                      synonyms: ['courageous'],
                      antonyms: ['cowardly'],
                    },
                  }),
                  word('the holiday', 'die Ferien', 'known', {
                    related: { synonyms: [], antonyms: [] },
                  }),
                  word('the lantern', 'die Laterne', 'known'),
                  word('the table', 'der Tisch', 'known'),
                ],
              },
            ],
            words: [],
          },
        ],
      },
    ],
  });
  // One entry per open word, in the order of the unit. Only the first gets
  // a suggestion.
  await modelAnswers('belligerent', {
    words: [
      { synonyms: ['hostile', 'aggressive'], antonyms: [] },
      { synonyms: [], antonyms: [] },
      { synonyms: [], antonyms: [] },
    ],
  });
  await openCourse(page, 'Englisch');
  await follow(page, 'Green Line 3');
  await follow(page, 'Unit 9 – Feelings');
  await follow(
    page,
    'Synonyme und Gegenteile bearbeiten',
    'Synonyme und Gegenteile',
  );

  await expect(
    page.getByText('3 Wörter sind noch nicht geprüft.'),
  ).toBeVisible();
  const save = page.getByRole('button', { name: 'Speichern' });
  await expect(save).toBeDisabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  await page.getByRole('button', { name: 'Vorschläge erstellen' }).click();
  const synonyms = page.getByLabel('Synonyme zu belligerent');
  await expect(synonyms).toHaveValue('hostile, aggressive');
  await expect(synonyms).toHaveAccessibleDescription(
    'Vorschlag – bitte prüfen.',
  );
  await expect(synonyms).toHaveAttribute('lang', 'en');
  // The lists already stored stay; only the open ones are filled.
  await expect(page.getByLabel('Synonyme zu brave')).toHaveValue('courageous');
  await expect(page.getByLabel('Gegenteile zu brave')).toHaveValue('cowardly');
  await expect(page.getByLabel('Synonyme zu the holiday')).toHaveValue('');
  // Most words get no suggestion; reviewing that settles their lists too.
  const tableSynonyms = page.getByLabel('Synonyme zu the table');
  await expect(tableSynonyms).toHaveValue('');
  await expect(tableSynonyms).toHaveAccessibleDescription(
    'Nichts vorgeschlagen.',
  );
  await expect(page.getByText('3 Wörter geändert')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  const antonyms = page.getByLabel('Gegenteile zu belligerent');
  await antonyms.fill('a, b, c, d, e, f, g, h, i');
  await expect(antonyms).toHaveAttribute('aria-invalid', 'true');
  await expect(antonyms).toHaveAccessibleDescription('Höchstens 8 Wörter.');
  await expect(save).toBeDisabled();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await antonyms.fill('peaceful, friendly');
  await expect(save).toBeEnabled();

  await save.click();
  await expect(page.getByText('Gespeichert.')).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(synonyms).not.toHaveAccessibleDescription(
    'Vorschlag – bitte prüfen.',
  );
  await expect(
    page.getByRole('button', { name: 'Vorschläge erstellen' }),
  ).toHaveCount(0);
  await page.reload();
  await expect(antonyms).toHaveValue('peaceful, friendly');
  await expect(synonyms).toHaveValue('hostile, aggressive');
  await expect(
    page.getByText('noch nicht geprüft', { exact: false }),
  ).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expect(failOnPageErrors(page)).resolves.toBeUndefined();
});
