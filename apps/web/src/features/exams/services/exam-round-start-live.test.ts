import { describe, expect, it } from 'bun:test';
import { Effect } from 'effect';
import {
  dueEntryId,
  firstReviewEntryId,
  fixtureCourseId,
  unintroducedEntryId,
} from '../../../shared/testing/introduced-card-fixture';
import { ExamStateError } from '../errors/exam-errors';
import { ExamService } from './exam-service';
import {
  answer,
  createLearnedExam,
  runExamTest,
} from './exam-service-live-test-support';

describe('ExamService round start', () => {
  it('starts no round for a test with nothing learned', async () => {
    await runExamTest(
      Effect.gen(function* () {
        const service = yield* ExamService;
        const unlearned = yield* service.create({
          courseId: fixtureCourseId,
          name: 'Neue Wörter',
          directions: ['to_target'],
          entryIds: [unintroducedEntryId],
        });
        expect(
          yield* Effect.flip(
            service.startRound({ examId: unlearned.examId, replacing: null }),
          ),
        ).toBeInstanceOf(ExamStateError);
      }),
    );
  });

  it('keeps an open round that the learner did not agree to give up', async () => {
    await runExamTest(
      Effect.gen(function* () {
        const service = yield* ExamService;
        const { examId } = yield* createLearnedExam();
        const first = yield* service.startRound({ examId, replacing: null });
        yield* answer(first.roundId, dueEntryId, 'to_target', true);

        // A page loaded before the round began, and one that agreed to give
        // up a round given up since.
        expect(
          yield* Effect.flip(service.startRound({ examId, replacing: null })),
        ).toBeInstanceOf(ExamStateError);
        const second = yield* service.startRound({
          examId,
          replacing: first.roundId,
        });
        expect(
          yield* Effect.flip(
            service.startRound({ examId, replacing: first.roundId }),
          ),
        ).toBeInstanceOf(ExamStateError);

        const exam = yield* service.get(examId);
        expect(exam.openRound).toMatchObject({
          id: second.roundId,
          answered: 0,
        });
        expect(exam.rounds.map((round) => round.id)).toEqual([
          second.roundId,
          first.roundId,
        ]);
      }),
    );
  });

  it('starts a round when the round the learner agreed to give up was finished meanwhile', async () => {
    await runExamTest(
      Effect.gen(function* () {
        const service = yield* ExamService;
        const { examId } = yield* createLearnedExam();
        const first = yield* service.startRound({ examId, replacing: null });
        for (const entryId of [dueEntryId, firstReviewEntryId]) {
          yield* answer(first.roundId, entryId, 'to_target', true);
          yield* answer(first.roundId, entryId, 'to_native', true);
        }
        const second = yield* service.startRound({
          examId,
          replacing: first.roundId,
        });
        const exam = yield* service.get(examId);
        expect(exam.openRound?.id).toBe(second.roundId);
        expect(exam.readiness.lastRound?.id).toBe(first.roundId);
      }),
    );
  });

  it('lets only one of two starts from the same page through', async () => {
    await runExamTest(
      Effect.gen(function* () {
        const service = yield* ExamService;
        const { examId } = yield* createLearnedExam();
        const results = yield* Effect.all(
          [
            Effect.result(service.startRound({ examId, replacing: null })),
            Effect.result(service.startRound({ examId, replacing: null })),
          ],
          { concurrency: 'unbounded' },
        );
        expect(
          results.filter((result) => result._tag === 'Success'),
        ).toHaveLength(1);
        const exam = yield* service.get(examId);
        expect(exam.rounds).toHaveLength(1);
      }),
    );
  });
});
