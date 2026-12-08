import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import { expect } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import { test } from './journey';
import { dueCourse, firstCourseId } from './practice-card';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const toEnglish = /Deutsch → Englisch/u;
const aDirection = /to_(?:target|native)/u;

// The course's cards are answered in another tab, so none is due any more.
const answerEverythingElsewhere = (courseId: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    yield* sql`update cards set due_at = now() + interval '7 days'
      where entry_id in (select id from entries where course_id = ${courseId})`;
  });

// The overview counted a card that is answered elsewhere before the sitting
// loads it, so the sitting starts with nothing left and says it is done.
test('a sitting whose cards were answered elsewhere meanwhile says practice is done', async ({
  page,
  signUp,
  database,
}) => {
  const member = await signUp({
    courses: [dueCourse([['the lighthouse', 'der Leuchtturm']])],
  });
  const courseId = await firstCourseId(database, member);
  // The sitting's cards are read once the learner starts it; that read is
  // held, as a slow connection would hold it, while the other tab answers.
  let caught = (): void => undefined;
  const reading = new Promise<void>((resolve) => {
    caught = resolve;
  });
  let release = (): void => undefined;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/_serverFn/**', async (route) => {
    // A read sends its data in the address.
    const call = decodeURIComponent(route.request().url());
    if (call.includes(courseId) && aDirection.test(call)) {
      caught();
      await released;
    }
    await route.fallback();
  });

  await page.getByRole('link', { name: '2 Karten üben' }).click();
  await page.getByRole('radio', { name: toEnglish }).check();
  await page.getByRole('link', { name: '1 Karte starten' }).click();
  await reading;
  await database(answerEverythingElsewhere(courseId));
  release();

  await expect(
    page.getByRole('heading', { level: 2, name: 'Für jetzt geschafft' }),
  ).toBeVisible();
  await expect(page.getByLabel('Deine Antwort')).toHaveCount(0);
  expect(await scanWcag22AaViolations(page)).toEqual([]);
});
