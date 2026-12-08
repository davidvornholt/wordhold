import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import { expect, type Page } from '@playwright/test';
import { word } from '../src/features/sample-data/content/sample-models';
import { expectControlEdgesAtThreeToOne } from './contrast';
import { test } from './journey';
import { dueCourse, edges, firstCourseId, openPractice } from './practice-card';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// The line an answer is typed on draws what is typed and the cursor itself,
// so that both stand on its rule as every standing word does, and the rule
// gives way where a letter's tail hangs below it.

const NO_COLOR = 'rgba(0, 0, 0, 0)';
// What paints the gaps under what is typed.
const gapsPainted = /linear-gradient/u;

// A rule gives way around the tail of a letter: a piece of the page lies
// over the rule there. Where a word stands on no rule, the piece has no
// color.
const gapColor = (gap: Element): string =>
  getComputedStyle(gap, '::before').backgroundColor;

type TypedStep = {
  // Where the cursor stands and how long the drawn text is, in em.
  readonly cursor: number;
  readonly text: number;
  readonly place: string | undefined;
};

// On a unit's page, of the title's letters only the y hangs below its rule,
// and the rule gives way to it in the page's own color. A word in the list
// stands on a hairline, and its tail hangs over that.
const expectTitleGivesWayToTails = async (page: Page, courseId: string) => {
  await page.goto(`/courses/${courseId}`);
  await page.getByRole('link', { name: 'Green Line 3' }).click();
  await page.getByRole('link', { name: 'Unit 3 – Holidays' }).click();
  const title = page.getByRole('heading', {
    level: 1,
    name: 'Unit 3 – Holidays',
  });
  const titleGap = title.locator('.tail-gap');
  await expect(titleGap).toHaveCount(1);
  const pageColor = await page.evaluate(
    () => getComputedStyle(document.body).backgroundColor,
  );
  expect(await titleGap.evaluate(gapColor)).toBe(pageColor);
  const listed = page
    .getByRole('listitem')
    .filter({ hasText: 'memory' })
    .locator('.tail-gap');
  await expect(listed).toHaveCount(1);
  expect(await listed.evaluate(gapColor)).toBe(NO_COLOR);
};

// Notes, in the page, where the cursor stands and how long the drawn text
// is at the end of the step that types each letter (__typedSteps), so
// before any frame can be drawn with the letter and the old cursor.
const watchTypedSteps = () => {
  const steps: Array<TypedStep> = [];
  document.addEventListener('input', () => {
    const caret = document.querySelector<HTMLElement>('.typed-caret');
    const drawn = document.querySelector<HTMLElement>('.typed-text');
    if (!(caret && drawn)) {
      return;
    }
    steps.push({
      cursor: Number.parseFloat(caret.style.getPropertyValue('--caret-at')),
      text:
        drawn.getBoundingClientRect().width /
        Number.parseFloat(getComputedStyle(drawn).fontSize),
      place: caret.dataset.place,
    });
  });
  Object.defineProperty(globalThis, '__typedSteps', { get: () => steps });
};

// The cursor of the empty line stands on its rule, moves in the same step
// as each typed letter, and follows the field's cursor.
const expectCursorOnRule = async (page: Page) => {
  const answer = page.getByLabel('Deine Antwort');
  // The field's own cursor and text are not drawn, and neither is its
  // placeholder: an empty line says where to write with its cursor alone.
  await expect(answer).toHaveCSS('caret-color', NO_COLOR);
  expect(
    await answer.evaluate(
      (field) => getComputedStyle(field, '::placeholder').color,
    ),
  ).toBe(NO_COLOR);
  const cursor = page.locator('.typed-caret');
  await expect(cursor).toHaveAttribute('data-caret', 'blinks');
  // It stands still for whoever asks for less motion.
  await expect(cursor).toHaveCSS('animation-name', 'none');
  const line = await edges(page.locator('.word-line'));
  const rule = await edges(page.locator('.word-line-rule'));
  const empty = await edges(cursor);
  expect(empty.left).toBeCloseTo(line.left, 0);
  // Its foot is on the rule: it neither hangs over the rule nor crosses it.
  expect(Math.abs(empty.bottom - rule.top)).toBeLessThan(0.75);

  await page.evaluate(watchTypedSteps);
  await answer.pressSequentially('memory');
  const steps = await page.evaluate(
    () => Reflect.get(globalThis, '__typedSteps') as Array<TypedStep>,
  );
  expect(steps).toHaveLength(6);
  for (const step of steps) {
    expect(step.place).toBe('trails');
    expect(Math.abs(step.cursor - step.text)).toBeLessThan(0.01);
  }

  const drawn = await edges(page.locator('.typed-text'));
  const after = await edges(cursor);
  // After the last letter it keeps clear of that letter.
  expect(after.left).toBeGreaterThan(drawn.right);
  expect(after.left - drawn.right).toBeLessThan(8);
  expect(Math.abs(after.bottom - rule.top)).toBeLessThan(0.75);
  // It follows the field's cursor between the letters.
  await answer.press('ArrowLeft');
  await expect
    .poll(async () => (await edges(cursor)).left)
    .toBeLessThan(after.left - 10);
  await answer.press('Home');
  await expect
    .poll(async () => (await edges(cursor)).left)
    .toBeCloseTo(line.left, 0);
  // A selection is shown by the field, and no cursor with it.
  await answer.press('Shift+End');
  await expect(cursor).toBeHidden();
  await answer.press('End');
  await expect(cursor).toBeVisible();
};

// A browser sets the baseline a whole number of pixels below the top of a
// line. In a line that is not a whole number of pixels tall, letters stand
// up to a pixel over the rule. The size of the letters follows the height
// of the window, so straight letters touch their rule at every height.
const expectStraightLettersOnRule = async (page: Page) => {
  const answer = page.getByLabel('Deine Antwort');
  for (const height of [600, 700, 800]) {
    await page.setViewportSize({ width: 1280, height });
    await answer.fill('memory');
    const lineHeight = await page
      .locator('.typed-line .word')
      .evaluate((standing) =>
        Number.parseFloat(getComputedStyle(standing).lineHeight),
      );
    expect(lineHeight % 1).toBe(0);
    const rule = await edges(page.locator('.word-line-rule'));
    const typed = await edges(page.locator('.typed-line .word'));
    expect(Math.abs(typed.bottom - rule.top)).toBeLessThan(0.01);
  }
};

test('the answer line draws what is typed on its rule, with its cursor and the tails of its letters', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({
    courses: [
      dueCourse([
        ['memory', 'Erinnerung'],
        ['holiday', 'Ferien'],
      ]),
    ],
  });
  const courseId = await firstCourseId(database, member);
  await expectTitleGivesWayToTails(page, courseId);
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  await openPractice(page, courseId);
  const answer = page.getByLabel('Deine Antwort');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  // An English answer offers no special characters.
  await expect(page.getByRole('button', { name: 'Sonderzeichen' })).toHaveCount(
    0,
  );
  await expectCursorOnRule(page);

  // The line gives way to the tails of what is typed. It draws the answer
  // itself to know its tails; only the field is read.
  const gaps = page.locator('.typed-gaps');
  await answer.fill('');
  await expect(gaps).toHaveCSS('background-image', 'none');
  await answer.fill('happy');
  await expect(gaps).toHaveCSS('background-image', gapsPainted);
  await expect(page.locator('[aria-hidden="true"] .typed-text')).toHaveText(
    'happy',
  );
  await expect(answer).toHaveValue('happy');
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await answer.fill('');
  await expect(gaps).toHaveCSS('background-image', 'none');

  // An empty line that has lost the focus still says where to write.
  await page.getByRole('button', { name: 'Weiß ich nicht' }).focus();
  const cursor = page.locator('.typed-caret');
  await expect(cursor).toHaveAttribute('data-caret', 'waits');
  await expect(cursor).toBeVisible();

  await expectStraightLettersOnRule(page);
});

test('a French answer gets its accents from under the key', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({
    courses: [
      dueCourse([word('le garçon', 'der Junge', 'due')], {
        name: 'Französisch',
        targetLanguage: 'fr',
      }),
    ],
  });
  await openPractice(page, await firstCourseId(database, member));
  const answer = page.getByLabel('Deine Antwort');
  const toggle = page.getByRole('button', { name: 'Sonderzeichen' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  const cedilla = page.getByRole('button', { name: 'c mit Cedille' });
  await expect(cedilla).toBeHidden();
  expect(await scanWcag22AaViolations(page)).toEqual([]);

  // The characters open under the key, so the line and the key stay put.
  const key = page.getByRole('button', { name: 'Prüfen' });
  const closed = [await answer.boundingBox(), await key.boundingBox()];
  await toggle.click();
  await expect(cedilla).toBeVisible();
  expect([await answer.boundingBox(), await key.boundingBox()]).toEqual(closed);
  const keyBox = await edges(key);
  expect((await edges(cedilla)).top).toBeGreaterThan(keyBox.bottom);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
  await expectControlEdgesAtThreeToOne(page);
  await expect(answer).toBeFocused();
  await answer.pressSequentially('le gar');
  await cedilla.click();
  await expect(answer).toBeFocused();
  await answer.pressSequentially('on');
  await expect(answer).toHaveValue('le garçon');

  await key.click();
  await expect(page.getByText('Richtig', { exact: true })).toBeVisible();
  // A judged answer takes no more characters.
  await expect(page.getByRole('button', { name: 'Sonderzeichen' })).toHaveCount(
    0,
  );
  expect(await scanWcag22AaViolations(page)).toEqual([]);
});
