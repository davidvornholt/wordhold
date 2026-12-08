// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import type { Page } from '@playwright/test';
import type { JudgeVerdictData } from '@wordhold/ai/judge/schema';
import type { SentenceVerdictData } from '@wordhold/ai/sentence/judge-schema';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';

// What the practice journeys share: the model's verdicts, the records they
// look up, and a stand-in for the browser's audio that records what plays.

const passed = { ok: true, note: null } as const;

// The judge's verdict on a word: right, wrong in one dimension, or right in
// other words than the book's.
export const judgeVerdict = (
  verdict: Partial<JudgeVerdictData> = {},
): JudgeVerdictData => ({
  correct: false,
  acceptAsAlternative: false,
  otherWording: false,
  meaning: passed,
  grammar: passed,
  idiomaticity: passed,
  spelling: passed,
  intendedConstruction: passed,
  explanation: null,
  ...verdict,
});

export const misspelled = (note: string): JudgeVerdictData =>
  judgeVerdict({ spelling: { ok: false, note }, explanation: note });

export const inOtherWords: JudgeVerdictData = judgeVerdict({
  otherWording: true,
});

export const sentenceVerdict = (
  verdict: Partial<SentenceVerdictData> = {},
): SentenceVerdictData => ({
  meaningKept: true,
  grammatical: true,
  spelledCorrectly: true,
  wordUsed: true,
  correction: null,
  explanation: '',
  ...verdict,
});

// The entry of a member's course with this word, and its course.
export const entryOf = (userId: string, targetText: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const [row] = yield* sql<{
      readonly entryId: string;
      readonly courseId: string;
    }>`select e.id as "entryId", e.course_id as "courseId"
      from entries e join courses co on co.id = e.course_id
      where co.owner_id = ${userId} and e.target_text = ${targetText}`;
    if (row === undefined) {
      return yield* Effect.die(`No entry ${targetText} for ${userId}.`);
    }
    return row;
  });

// When a member's cards in one direction are due next.
export const dueDates = (
  userId: string,
  direction: 'to_target' | 'to_native',
) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const rows = yield* sql<{ readonly dueAt: Date }>`
      select c.due_at as "dueAt" from cards c
      join entries e on e.id = c.entry_id
      join courses co on co.id = e.course_id
      where co.owner_id = ${userId} and c.direction = ${direction}
      order by e.target_text`;
    return rows.map((row) => row.dueAt.toISOString());
  });

// The word the card on screen asks for.
export const askedWord = async (page: Page) =>
  (await page.locator('form h2').first().textContent()) ?? '';

// Replaces the browser's audio with one that only records what it was asked
// to play and pause, so a test can tell what the learner would have heard.
export const recordAudio = () => {
  const played: Array<string> = [];
  const paused: Array<string> = [];
  class RecordedAudio {
    readonly source: string;
    onended: (() => void) | null = null;
    currentTime = 0;
    constructor(source: string) {
      this.source = source;
    }
    pause() {
      paused.push(this.source);
    }
    play() {
      played.push(this.source);
      return Promise.resolve();
    }
  }
  Object.defineProperty(globalThis, 'Audio', { value: RecordedAudio });
  Object.defineProperty(globalThis, '__played', { get: () => played });
  Object.defineProperty(globalThis, '__paused', { get: () => paused });
};

export const playedAudio = (page: Page): Promise<ReadonlyArray<string>> =>
  page.evaluate(() => Reflect.get(globalThis, '__played'));

export const pausedAudio = (page: Page): Promise<ReadonlyArray<string>> =>
  page.evaluate(() => Reflect.get(globalThis, '__paused'));

// How much of a summary's bar each of its stretches takes, in cards.
export const barShares = (page: Page) =>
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

// How wide each stretch of a summary's bar is drawn, in pixels.
export const stretchWidths = (page: Page) =>
  page
    .locator('[data-stretch]')
    .evaluateAll((stretches) =>
      stretches.map((stretch) => stretch.getBoundingClientRect().width),
    );

// How elements are painted: their color and, for a broken stretch, its
// pattern.
export const paint = (
  page: Page,
  selector: string,
): Promise<ReadonlyArray<string>> =>
  page.locator(selector).evaluateAll((elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element);
      return `${style.backgroundColor} ${style.backgroundImage}`;
    }),
  );
