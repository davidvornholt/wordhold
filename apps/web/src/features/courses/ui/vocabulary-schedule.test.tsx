import { describe, expect, it } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { OwnerTimeZoneContext } from '../../../shared/dates/owner-time-zone';
import type { VocabularyEntry } from '../schemas/course-units';
import { ScheduleItems } from './vocabulary-schedule';
import {
  answerSuffix,
  answerTally,
  cardStatus,
  entryStanding,
  hasOpenLearning,
  learningChangeFor,
  scheduleSummary,
  type VocabularyCard,
} from './vocabulary-schedule-status';

const entry: VocabularyEntry = {
  id: '00000000-0000-0000-0000-000000000001',
  revision: 0,
  bookId: '00000000-0000-0000-0000-000000000009',
  bookName: 'Green Line 3',
  unitId: '00000000-0000-0000-0000-000000000002',
  unitName: 'Unit 1',
  targetText: 'memory',
  nativeText: 'die Erinnerung',
  keyPoints: null,
  synonyms: null,
  antonyms: null,
  spellingPitfalls: null,
  example: null,
  introduced: true,
  cards: [
    {
      cardId: '00000000-0000-0000-0000-000000000003',
      direction: 'to_target',
      state: 'review',
      dueAt: new Date('2026-08-30T22:00:00Z'),
      introducedAt: new Date('2026-08-20T10:00:00Z'),
      failures: 0,
      hardAnswers: 2,
    },
    {
      cardId: '00000000-0000-0000-0000-000000000004',
      direction: 'to_native',
      state: 'review',
      dueAt: new Date('2026-08-28T10:00:00Z'),
      introducedAt: new Date('2026-08-20T10:00:00Z'),
      failures: 1,
      hardAnswers: 0,
    },
  ],
};

const now = new Date('2026-08-29T10:00:00Z');
const berlin = 'Europe/Berlin';

describe('vocabulary schedule', () => {
  it('keeps a disabled direction out of the compact regular-plan status', () => {
    const summary = scheduleSummary(entry, ['to_target'], now, berlin);

    expect(summary).toContain('Nächste Wiederholung am 31.08.2026');
    expect(summary).not.toContain('Richtungen fällig');
  });

  it('lists a disabled direction as outside the plan', () => {
    const markup = renderToStaticMarkup(
      <OwnerTimeZoneContext value={berlin}>
        <dl>
          <ScheduleItems
            enabledDirections={['to_target']}
            entry={entry}
            now={now}
            renderCardAction={() => null}
            subject={{ kind: 'language', targetLanguage: 'en' }}
          />
        </dl>
      </OwnerTimeZoneContext>,
    );

    expect(markup).toContain('Nächste Wiederholung am 31.08.2026');
    expect(markup).toContain('Nicht im Lernplan');
    expect(markup).toContain('2× fast richtig');
    expect(markup).toContain('1× nicht gewusst');
  });

  it('tallies answers not known and right only just in the planned directions', () => {
    const tally = answerTally(entry, ['to_target']);

    expect(tally).toEqual({ failures: 0, hardAnswers: 2 });
    expect(answerSuffix(tally)).toBe(' · 2× fast richtig');
    expect(answerSuffix(answerTally(entry, ['to_target', 'to_native']))).toBe(
      ' · 1× nicht gewusst · 2× fast richtig',
    );
    expect(answerSuffix(answerTally(entry, []))).toBe('');
  });

  it('lets synonyms and antonyms wait for their word instead of learning them', () => {
    const target: VocabularyCard = {
      cardId: '00000000-0000-0000-0000-000000000005',
      direction: 'to_target',
      state: 'new',
      dueAt: null,
      introducedAt: null,
      failures: 0,
      hardAnswers: 0,
    };
    const synonym: VocabularyCard = {
      ...target,
      cardId: '00000000-0000-0000-0000-000000000006',
      direction: 'to_synonym',
    };
    const unlearned: VocabularyEntry = {
      ...entry,
      synonyms: ['recollection'],
      introduced: false,
      cards: [target, synonym],
    };

    expect(cardStatus(synonym, now, berlin)).toBe(
      'Wird abgefragt, sobald die Vokabel kennengelernt ist',
    );
    expect(learningChangeFor(synonym)).toBeNull();
    expect(learningChangeFor(target)).toBe('skip');
    expect(hasOpenLearning([unlearned], ['to_synonym'])).toBe(false);
    expect(hasOpenLearning([unlearned], ['to_target', 'to_synonym'])).toBe(
      true,
    );
  });
});

describe('how a word stands in a list', () => {
  it('stands a word as firmly as the direction that comes back first', () => {
    const [first, second] = entry.cards;
    const withDueDates = (
      firstDue: string,
      secondDue: string,
    ): VocabularyEntry => ({
      ...entry,
      cards: [
        { ...first, dueAt: new Date(firstDue) } as VocabularyCard,
        { ...second, dueAt: new Date(secondDue) } as VocabularyCard,
      ],
    });
    const both: ReadonlyArray<VocabularyCard['direction']> = [
      'to_target',
      'to_native',
    ];

    // Overdue in one direction, a day ahead in the other.
    expect(entryStanding(entry, both, now)).toEqual({
      hold: 'shaky',
      hollow: false,
    });
    expect(
      entryStanding(
        withDueDates('2026-12-01T10:00:00Z', '2026-09-03T10:00:00Z'),
        both,
        now,
      ),
    ).toEqual({ hold: 'settling', hollow: false });
    // A direction the course does not practise does not weaken the word.
    expect(
      entryStanding(
        withDueDates('2026-12-01T10:00:00Z', '2026-08-28T10:00:00Z'),
        ['to_target'],
        now,
      ),
    ).toEqual({ hold: 'held', hollow: false });
  });

  it('draws a word as outlines until one direction is learned', () => {
    const [first, second] = entry.cards;
    const unlearned = {
      state: 'new',
      dueAt: null,
      introducedAt: null,
    } as const;
    const both: ReadonlyArray<VocabularyCard['direction']> = [
      'to_target',
      'to_native',
    ];

    expect(
      entryStanding(
        {
          ...entry,
          cards: [
            { ...first, ...unlearned } as VocabularyCard,
            { ...second, ...unlearned } as VocabularyCard,
          ],
        },
        both,
        now,
      ),
    ).toEqual({ hold: 'firm', hollow: true });
    // Learned in one direction but not practised yet: filled and loose.
    expect(
      entryStanding(
        {
          ...entry,
          cards: [
            { ...first, ...unlearned } as VocabularyCard,
            { ...second, state: 'new', dueAt: null } as VocabularyCard,
          ],
        },
        both,
        now,
      ),
    ).toEqual({ hold: 'shaky', hollow: false });
  });
});
