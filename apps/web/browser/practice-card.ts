// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Locator and Page through playwright/test, a chain Biome does not follow.
import { expect, type Locator, type Page } from '@playwright/test';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import type {
  SampleCourse,
  SampleWord,
} from '../src/features/sample-data/content/sample-models';
import { word } from '../src/features/sample-data/content/sample-models';
import { modelAnswers, releaseModel } from './fake-providers/script';
import type { DatabaseRunner, Member } from './journey';

// What the tests of the practice card share: a course whose words are due,
// the way into its practice, and the judge's verdicts.

// A course with one unit of words, each due today in both directions.
export const dueCourse = (
  words: ReadonlyArray<SampleWord | readonly [string, string]>,
  options: {
    readonly name?: string;
    readonly targetLanguage?: 'en' | 'fr' | 'es';
  } = {},
): SampleCourse => ({
  kind: 'language',
  name: options.name ?? 'Englisch',
  targetLanguage: options.targetLanguage ?? 'en',
  practisesRelatedWords: false,
  books: [
    {
      name: 'Green Line 3',
      units: [
        {
          name: 'Unit 3 – Holidays',
          words: words.map((each) =>
            'target' in each ? each : word(each[0], each[1], 'due'),
          ),
        },
      ],
      words: [],
    },
  ],
});

export const firstCourseId = (database: DatabaseRunner, member: Member) =>
  database(
    Effect.gen(function* () {
      const sql = yield* Database;
      const [course] = yield* sql<{ readonly id: string }>`
        select id from courses where owner_id = ${member.userId}
        order by created_at limit 1`;
      return course?.id ?? '';
    }),
  );

// Opens practice into the course's language. The server shuffles a sitting's
// cards, so a test that needs a certain card first loads the sitting again
// until that card comes first; loading a sitting changes nothing.
export const openPractice = async (
  page: Page,
  courseId: string,
  first?: string,
): Promise<void> => {
  const prompt = page.getByRole('heading', { level: 2 });
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await page.goto(`/courses/${courseId}/practice?direction=to_target`);
    await expect(page.getByLabel('Deine Antwort')).toBeFocused();
    if (first === undefined || (await prompt.textContent()) === first) {
      return;
    }
  }
  throw new Error(`The card "${first}" never came first.`);
};

// The card's prompt, the word to translate.
export const promptOf = (page: Page): Promise<string> =>
  page
    .getByRole('heading', { level: 2 })
    .textContent()
    .then((text) => text ?? '');

// A verdict of the judge, in the shape its schema asks for.
export const judgeVerdict = (
  correct: boolean,
  options: {
    readonly explanation?: string | null;
    readonly acceptAsAlternative?: boolean;
  } = {},
) => {
  const dimension = { ok: correct, note: null };
  return {
    correct,
    acceptAsAlternative: options.acceptAsAlternative ?? false,
    otherWording: false,
    meaning: dimension,
    grammar: { ok: true, note: null },
    idiomaticity: { ok: true, note: null },
    spelling: { ok: true, note: null },
    intendedConstruction: dimension,
    explanation: options.explanation ?? null,
  };
};

// What only the judge's request for this answer holds: the answer as the
// prompt quotes it, inside the request's JSON. `answer` must be one no other
// test types.
export const judgedAnswer = (answer: string): string =>
  `\\"answer\\":\\"${answer}\\"`;

// The judge rejects an answer.
export const judgeRejects = (
  answer: string,
  options: {
    readonly delayMs?: number;
    readonly held?: boolean;
    readonly explanation?: string;
  } = {},
) =>
  modelAnswers(
    judgedAnswer(answer),
    judgeVerdict(false, { explanation: options.explanation ?? null }),
    {
      ...(options.delayMs === undefined ? {} : { delayMs: options.delayMs }),
      ...(options.held === undefined ? {} : { held: options.held }),
    },
  );

// The judge sends its held verdict on an answer.
export const releaseJudge = (answer: string): Promise<void> =>
  releaseModel(judgedAnswer(answer));

// Where a part of the page is drawn.
export const edges = async (part: Locator) => {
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

export type Place = { readonly left?: number; readonly top?: number };

// Where the card's key stands: the one that checks an answer, or the one
// that moves on once it is judged.
export const keyPlace = async (
  page: Page,
  name: 'Prüfen' | 'Weiter',
): Promise<Place> => {
  const key = page.getByRole('button', { exact: true, name });
  await expect(key).toBeVisible();
  const box = await key.boundingBox();
  return { left: box?.x, top: box?.y };
};

// A browser lays everything out in steps of a 64th of a pixel, and a line
// whose letters were set smaller to fit a long answer may land a step or
// two apart from the line it was typed on.
const LAYOUT_STEPS = 0.05;

export const expectNearlySamePlace = (place: Place, open: Place): void => {
  expect(place.left).toBe(open.left);
  expect(Math.abs((place.top ?? 0) - (open.top ?? 0))).toBeLessThan(
    LAYOUT_STEPS,
  );
};
