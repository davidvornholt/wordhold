import { expect, test } from '@playwright/test';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// The line an answer is typed on draws what is typed and the cursor itself,
// so that both stand on its rule as every standing word does.

const NO_COLOR = 'rgba(0, 0, 0, 0)';

type Locator = ReturnType<
  Parameters<Parameters<typeof test>[2]>[0]['page']['locator']
>;

const edges = async (part: Locator) => {
  const box = await part.boundingBox();
  if (box === null) {
    throw new Error('The part is not on the page.');
  }
  return {
    left: box.x,
    right: box.x + box.width,
    top: box.y,
    bottom: box.y + box.height,
  };
};

test('the cursor of the answer line stands on its rule', async ({ page }) => {
  await page.goto('/?state=practice-session');
  const answer = page.getByLabel('Deine Antwort');
  await expect(answer).toBeFocused();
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

  await answer.pressSequentially('memory');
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

  // An empty line that has lost the focus still says where to write.
  await answer.fill('');
  await page.getByRole('button', { name: 'Weiß ich nicht' }).focus();
  await expect(cursor).toHaveAttribute('data-caret', 'waits');
  await expect(cursor).toBeVisible();
});

type TypedStep = {
  // Where the cursor stands and how long the drawn text is, in em.
  readonly cursor: number;
  readonly text: number;
  readonly place: string | undefined;
};

test('the cursor moves in the same step as the typed letter', async ({
  page,
}) => {
  await page.goto('/?state=practice-session');
  const answer = page.getByLabel('Deine Antwort');
  await expect(answer).toBeFocused();
  // The cursor is read at the end of the step that types each letter, so
  // before any frame can be drawn with the letter and the old cursor.
  await page.evaluate(() => {
    const steps: Array<TypedStep> = [];
    document.addEventListener('input', () => {
      const cursor = document.querySelector<HTMLElement>('.typed-caret');
      const drawn = document.querySelector<HTMLElement>('.typed-text');
      if (!(cursor && drawn)) {
        return;
      }
      steps.push({
        cursor: Number.parseFloat(cursor.style.getPropertyValue('--caret-at')),
        text:
          drawn.getBoundingClientRect().width /
          Number.parseFloat(getComputedStyle(drawn).fontSize),
        place: cursor.dataset.place,
      });
    });
    Object.defineProperty(globalThis, '__typedSteps', { get: () => steps });
  });
  await answer.pressSequentially('memory');
  const steps = await page.evaluate(
    () => Reflect.get(globalThis, '__typedSteps') as Array<TypedStep>,
  );
  expect(steps).toHaveLength(6);
  for (const step of steps) {
    expect(step.place).toBe('trails');
    expect(Math.abs(step.cursor - step.text)).toBeLessThan(0.01);
  }
});

for (const height of [600, 700, 800]) {
  test(`straight letters touch their rule in a window ${height}px tall`, async ({
    page,
  }) => {
    // A browser sets the baseline a whole number of pixels below the top of
    // a line. In a line that is not a whole number of pixels tall, letters
    // stand up to a pixel over the rule. The size of the letters follows the
    // height of the window.
    await page.setViewportSize({ width: 1280, height });
    await page.goto('/?state=practice-session');
    const answer = page.getByLabel('Deine Antwort');
    await answer.fill('memory');
    const lines = await page
      .locator('.word')
      .evaluateAll((words) =>
        words.map((word) =>
          Number.parseFloat(getComputedStyle(word).lineHeight),
        ),
      );
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(line % 1).toBe(0);
    }
    // What is typed stands on the rule of its line.
    const rule = await edges(page.locator('.word-line-rule'));
    const typed = await edges(page.locator('.typed-line .word'));
    expect(Math.abs(typed.bottom - rule.top)).toBeLessThan(0.01);
  });
}
