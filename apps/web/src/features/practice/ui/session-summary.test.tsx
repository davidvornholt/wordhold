import { describe, expect, it } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { OwnerTimeZoneContext } from '../../../shared/dates/owner-time-zone';
import { ratings } from '../../../shared/grading/rating';
import { sessionSectionSize } from '../../../shared/session/section-policy';
import type {
  PracticeItem,
  ResolvedSubmitResult,
} from '../schemas/practice-models';
import {
  advanceQueue,
  createSessionQueue,
  endSession,
  type SessionQueue,
} from '../services/session-queue';
import { SessionSummary } from './session-summary';

const item = (index: number): PracticeItem => ({
  cardId: `card-${index}`,
  revision: 0,
  direction: 'to_target',
  entryId: `entry-${index}`,
  targetText: `word-${index}`,
  nativeText: `Wort-${index}`,
  relatedWords: [],
  hasAudio: false,
  entryKnown: false,
  example: null,
  prompt: `Wort-${index}`,
  spellingPitfalls: null,
});

const right: ResolvedSubmitResult = {
  graded: true,
  correct: true,
  stored: true,
  revision: 1,
  rating: ratings.good,
  expectedAnswer: 'word',
  explanation: null,
  acceptedAsAlternative: false,
  keyPoints: null,
  schedule: {
    advanced: true,
    state: 'review',
    dueAt: new Date('2026-08-30T10:00:00Z'),
  },
  entryKnown: false,
};

// Answers the card at the head of the queue right.
const answerRight = (queue: SessionQueue): SessionQueue => {
  const card = queue.pending.at(0);
  if (card === undefined) {
    throw new Error('Expected a card at the head of the test queue.');
  }
  return advanceQueue(queue, card, right);
};

const stretchShare =
  /data-stretch="(?<stretch>\w+)" style="flex-grow:(?<share>\d+)"/gu;

// How much of the summary's bar each of its stretches takes, in cards.
const barShares = (queue: SessionQueue): Record<string, number> => {
  const markup = renderToStaticMarkup(
    <OwnerTimeZoneContext value="Europe/Berlin">
      <SessionSummary
        empty={{ title: 'Für jetzt geschafft', text: null, done: true }}
        queue={queue}
        remainingReady={0}
        renderBackControl={() => <button type="button">Zurück</button>}
        risingFrom={new Map()}
        words={[]}
      />
    </OwnerTimeZoneContext>,
  );
  return Object.fromEntries(
    [...markup.matchAll(stretchShare)].map((match) => [
      match.groups?.stretch,
      Number(match.groups?.share),
    ]),
  );
};

describe('the bar of a sitting’s summary', () => {
  it('leaves out the cards of a sitting that was ended before they were asked', () => {
    const later = 5;
    let queue = createSessionQueue(
      Array.from({ length: sessionSectionSize + later }, (_, index) =>
        item(index),
      ),
    );
    for (let asked = 0; asked < sessionSectionSize; asked += 1) {
      queue = answerRight(queue);
    }
    expect(queue.phase).toBe('checkpoint');

    // Every card that was asked was right at once, so the bar is whole.
    expect(barShares(endSession(queue))).toEqual({
      done: sessionSectionSize,
      again: 0,
      open: 0,
    });
  });
});
