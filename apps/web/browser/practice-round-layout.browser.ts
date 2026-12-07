import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { test } from './journey';
import {
  dueCourse,
  firstCourseId,
  judgeRejects,
  openPractice,
  promptOf,
} from './practice-card';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// What stands around the card of a practice round, that it stays where it
// is from one step of a card to the next, and where the keyboard's focus
// goes from step to step.

const words = new Map([
  ['Erinnerung', { right: 'memory', missed: 'memorq' }],
  ['Ferien', { right: 'holiday', missed: 'holidq' }],
]);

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

const escaped = (text: string) =>
  text.replaceAll(/[.*+?^${}()|[\]\\]/gu, '\\$&');

type Word = { readonly right: string; readonly missed: string };

// After a mistake the field asks for the answer to be written out on the
// line it was answered on; the hand stays on the keyboard, and Enter moves
// on once it matches. The verdict takes the row kept free under the line,
// so neither the key nor the line moves.
const missWithKeyboard = async (
  page: Page,
  asked: string,
  { right, missed }: Word,
) => {
  const key = page.locator('main button[type="submit"]');
  const rule = page.locator('main .word-line-rule');
  const before = [await key.boundingBox(), await rule.boundingBox()].map(
    (box) => box?.y,
  );
  const answer = page.getByLabel('Deine Antwort');
  await answer.fill(missed);
  await answer.press('Enter');
  const retype = page.getByLabel('Schreib die Antwort ab');
  await expect(retype).toBeFocused();
  await expect(retype).toHaveAccessibleDescription(
    new RegExp(`${escaped(asked)}.*Vorlage: ${escaped(right)}`, 'u'),
  );
  const next = page.getByRole('button', { name: 'Weiter' });
  await expect(next).toHaveAccessibleDescription(
    new RegExp(`Erwartet: ${escaped(right)}.*Noch nicht sicher`, 'u'),
  );
  await retype.fill(right);
  await expect(next).toBeEnabled();
  expect(
    [await key.boundingBox(), await rule.boundingBox()].map((box) => box?.y),
  ).toEqual(before);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await retype.press('Enter');
  return before[0];
};

// The bar's stretches are as wide as their shares.
const expectBarWidths = async (page: Page) => {
  const widths = await page
    .locator('[data-stretch]')
    .evaluateAll((stretches) =>
      stretches.map((stretch) => stretch.getBoundingClientRect().width),
    );
  expect(widths[0]).toBeGreaterThan(0);
  expect(widths[0]).toBeCloseTo(widths[1] ?? 0, 0);
  expect(widths[2]).toBe(0);
};

// The label stands over the shelf, and the first word under the label's
// first letter, where the word asked for and the line begin.
const expectShelfAligned = async (page: Page) => {
  const label = await page.getByText('Geübt', { exact: true }).boundingBox();
  const shelved = await page
    .getByRole('list', { name: 'Geübt' })
    .getByRole('listitem')
    .first()
    .boundingBox();
  const asked = await page.getByRole('heading', { level: 2 }).boundingBox();
  expect(shelved?.x).toBe(label?.x);
  expect(shelved?.x).toBe(asked?.x);
  expect(shelved?.y).toBeGreaterThan(
    (label?.y ?? 0) + (label?.height ?? 0) - 1,
  );
};

test('the round keeps its bar, its shelf, its key and the focus in step with the cards', async ({
  page,
  signUp,
  database,
}) => {
  for (const { missed } of words.values()) {
    await judgeRejects(missed);
  }
  const member = await signUp({
    courses: [
      dueCourse([...words].map(([asked, { right }]) => [right, asked])),
    ],
  });
  await openPractice(page, await firstCourseId(database, member));
  const answer = page.getByLabel('Deine Antwort');
  const firstPrompt = await promptOf(page);
  const first = words.get(firstPrompt) ?? { right: '', missed: '' };
  const [secondPrompt = '', second = first] =
    [...words].find(([asked]) => asked !== firstPrompt) ?? [];
  const heading = page.getByRole('heading', { level: 2 });

  // The field has the focus and is described by what it asks.
  await expect(answer).toBeFocused();
  await expect(answer).toHaveAccessibleDescription(firstPrompt);
  // The bar at the top says how far the round is, in words for assistive
  // technology and as a bar for everyone else.
  await expect(page.getByText('0 von 2 Karten bearbeitet')).toBeVisible();
  expect(await barShares(page)).toEqual({ done: 0, again: 0, open: 2 });
  // A shelf nothing stands on yet is not shown, but keeps its room, so the
  // card stays where it is when the first word comes.
  const shelf = page.getByRole('list', { name: 'Geübt', includeHidden: true });
  await expect(shelf).toBeHidden();
  await expect(page.getByText('Geübt', { exact: true })).toBeHidden();
  const emptyShelf = await shelf.boundingBox();
  const cardBefore = await heading.boundingBox();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);

  const keyTop = await missWithKeyboard(page, firstPrompt, first);
  await expect(heading).toHaveText(secondPrompt);
  await expect(answer).toBeFocused();
  await expect(answer).toHaveAccessibleDescription(secondPrompt);
  // A missed card is asked, but not done with: its stretch is broken. Its
  // word comes back in the after-round, so the shelf may not show its
  // answer meanwhile.
  expect(await barShares(page)).toEqual({ done: 0, again: 1, open: 1 });
  const practised = shelf.getByRole('listitem');
  await expect(practised).toHaveCount(0);

  // A right word stands on that line, with its verdict in the same row.
  await answer.fill(second.right);
  await answer.press('Enter');
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  expect(
    (await page.locator('main button[type="submit"]').boundingBox())?.y,
  ).toBe(keyTop);
  const next = page.getByRole('button', { name: 'Weiter' });
  await next.click();

  await expect(page.getByText('Nachrunde', { exact: true })).toBeVisible();
  await expect(heading).toHaveText(firstPrompt);
  expect(await barShares(page)).toEqual({ done: 1, again: 1, open: 0 });
  await expectBarWidths(page);
  // The practised word stands on the shelf, which took the room it kept,
  // so the card has not moved.
  await expect(practised).toHaveCount(1);
  await expect(shelf).toBeVisible();
  await expect(practised).toContainText(second.right);
  await expect(page.locator('main')).not.toContainText(first.right);
  expect((await shelf.boundingBox())?.y).toBe(emptyShelf?.y);
  expect((await heading.boundingBox())?.y).toBe(cardBefore?.y);
  await expectShelfAligned(page);
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  // Once it is answered, the summary names both words.
  await answer.fill(first.right);
  await answer.press('Enter');
  await next.click();
  await expect(
    page.getByRole('link', { name: 'Zurück zur Übersicht' }),
  ).toBeVisible();
  await expect(page.getByText(first.right).first()).toBeAttached();
  await expect(page.getByText(second.right).first()).toBeAttached();
});
