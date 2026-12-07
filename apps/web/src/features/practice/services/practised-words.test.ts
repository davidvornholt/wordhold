import { describe, expect, it } from 'bun:test';
import type { ResolvedSubmitResult } from '../schemas/practice-models';
import {
  practisedHold,
  recordPractised,
  settledWords,
} from './practised-words';

const now = new Date('2026-12-05T10:00:00Z');
const inTenDays = new Date('2026-12-15T10:00:00Z');
const inTenMinutes = new Date('2026-12-05T10:10:00Z');

const graded = (
  correct: boolean,
  dueAt: Date | null,
): ResolvedSubmitResult => ({
  graded: true,
  correct,
  stored: true,
  revision: 1,
  rating: correct ? 3 : 1,
  expectedAnswer: 'memory',
  explanation: null,
  acceptedAsAlternative: false,
  keyPoints: null,
  schedule: { advanced: true, state: 'review', dueAt },
  entryKnown: false,
});

const memory = {
  cardId: 'memory-to-target',
  entryId: 'memory',
  targetText: 'memory',
  prompt: 'Erinnerung',
};
const memoryToNative = {
  ...memory,
  cardId: 'memory-to-native',
  prompt: 'memory',
};
const holiday = {
  cardId: 'holiday-to-target',
  entryId: 'holiday',
  targetText: 'holiday',
  prompt: 'Ferien',
};
const tomorrow = new Date('2026-12-06T10:00:00Z');

const answer = (
  card: typeof memory,
  result: ResolvedSubmitResult,
  kind: 'language' | 'terms' = 'language',
) => ({ card, kind, language: 'en' as const, result });

describe('practised words', () => {
  it('names a word by itself whichever way it was asked', () => {
    const words = recordPractised([], answer(memory, graded(true, inTenDays)));
    expect(words.map((word) => word.text)).toEqual(['memory']);
  });

  it('names a term by what was asked', () => {
    const words = recordPractised(
      [],
      answer(memory, graded(true, inTenDays), 'terms'),
    );
    expect(words.map((word) => word.text)).toEqual(['Erinnerung']);
  });

  it('leaves out an answer that could not be graded', () => {
    expect(
      recordPractised(
        [],
        answer(memory, {
          graded: false,
          expectedAnswer: 'memory',
          message: 'Der KI-Prüfer ist gerade nicht erreichbar.',
        }),
      ),
    ).toEqual([]);
  });

  it('keeps the place of a word answered again and remembers its miss', () => {
    const first = recordPractised(
      recordPractised([], answer(memory, graded(false, inTenMinutes))),
      answer(holiday, graded(true, inTenDays)),
    );
    const again = recordPractised(
      first,
      answer(memory, graded(true, inTenDays)),
    );
    expect(again.map((word) => word.text)).toEqual(['memory', 'holiday']);
    expect(again[0]).toMatchObject({ correct: true, missed: true });
  });

  it('names the earliest date on which one of its cards returns', () => {
    const [word] = recordPractised(
      recordPractised([], answer(memory, graded(true, tomorrow))),
      answer(memoryToNative, graded(true, inTenDays)),
    );
    expect(word?.dueAt).toEqual(tomorrow);
  });

  it('takes the date of a card answered again from its latest answer', () => {
    const [word] = recordPractised(
      recordPractised(
        recordPractised([], answer(memory, graded(false, inTenMinutes))),
        answer(memoryToNative, graded(true, inTenDays)),
      ),
      answer(memory, graded(true, tomorrow)),
    );
    expect(word?.dueAt).toEqual(tomorrow);
  });

  it('cuts a long text short', () => {
    const [word] = recordPractised(
      [],
      answer(
        { ...memory, targetText: 'to take something into consideration' },
        graded(true, inTenDays),
      ),
    );
    expect(word?.text).toBe('to take something into cons…');
  });

  it('stands by its next date unless the word was missed', () => {
    const [held] = recordPractised([], answer(memory, graded(true, inTenDays)));
    const [missed] = recordPractised(
      recordPractised([], answer(memory, graded(false, inTenMinutes))),
      answer(memory, graded(true, inTenDays)),
    );
    expect(held === undefined ? null : practisedHold(held, now)).toBe('firm');
    expect(missed === undefined ? null : practisedHold(missed, now)).toBe(
      'shaky',
    );
  });

  it('leaves out a word that is still to be asked', () => {
    const words = recordPractised(
      recordPractised([], answer(memory, graded(false, inTenMinutes))),
      answer(holiday, graded(true, inTenDays)),
    );
    // The missed word comes once more, so its answer may not be seen.
    expect(settledWords(words, [memory]).map((word) => word.text)).toEqual([
      'holiday',
    ]);
    expect(settledWords(words, []).map((word) => word.text)).toEqual([
      'memory',
      'holiday',
    ]);
  });
});
