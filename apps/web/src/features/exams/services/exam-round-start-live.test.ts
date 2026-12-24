import { describe, expect, it } from 'bun:test';
import { Database } from '@wordhold/db/client';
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

// Starts a round while another transaction holds the uncommitted `write`, and
// commits it once the start waits for it, so the start began before the
// write was saved.
const startDuringWrite = <E>(
  examId: string,
  write: Effect.Effect<void, E, Database>,
) =>
  Effect.gen(function* () {
    const service = yield* ExamService;
    const sql = yield* Database;
    const written = Promise.withResolvers<number>();
    const commit = Promise.withResolvers<void>();
    let startReturned = false;
    const [, start] = yield* Effect.all(
      [
        sql.withTransaction(
          Effect.gen(function* () {
            const [backend] = yield* sql<{ readonly pid: number }>`
              select pg_backend_pid() as pid
            `;
            yield* write;
            written.resolve(backend?.pid ?? 0);
            yield* Effect.promise(() => commit.promise);
          }),
        ),
        Effect.gen(function* () {
          yield* Effect.promise(() => written.promise);
          const result = yield* Effect.result(
            service.startRound({ examId, replacing: null }),
          );
          startReturned = true;
          return result;
        }),
        Effect.gen(function* () {
          const pid = yield* Effect.promise(() => written.promise);
          let readyToCommit = false;
          while (!readyToCommit) {
            const [row] = yield* sql<{ readonly blocked: boolean }>`
              select exists (
                select 1 from pg_stat_activity
                where datname = current_database()
                  and ${pid} = any(pg_blocking_pids(pid))
              ) as blocked
            `;
            readyToCommit = startReturned || row?.blocked === true;
            if (!readyToCommit) {
              yield* Effect.sleep('10 millis');
            }
          }
          commit.resolve();
        }),
      ],
      { concurrency: 'unbounded' },
    ).pipe(Effect.timeout('3 seconds'));
    return start;
  });

describe('ExamService round start beside other writes', () => {
  it('asks the test as saved by an edit that the start waited for', async () => {
    await runExamTest(
      Effect.gen(function* () {
        const service = yield* ExamService;
        const sql = yield* Database;
        const { examId } = yield* createLearnedExam();
        // An edit that replaces the learned words with a new one, as
        // `updateExam` does.
        const start = yield* startDuringWrite(
          examId,
          Effect.gen(function* () {
            yield* sql`select id from exams where id = ${examId} for update`;
            yield* sql`delete from exam_entries where exam_id = ${examId}`;
            yield* sql`
              insert into exam_entries (exam_id, entry_id)
              values (${examId}, ${unintroducedEntryId})
            `;
          }),
        );
        // Nothing learned, rather than a database error.
        expect(start._tag === 'Failure' && start.failure).toBeInstanceOf(
          ExamStateError,
        );
        const exam = yield* service.get(examId);
        expect(exam.rounds).toEqual([]);
      }),
    );
  });

  it('starts no round when the learned words are deleted while it starts', async () => {
    await runExamTest(
      Effect.gen(function* () {
        const service = yield* ExamService;
        const sql = yield* Database;
        const { examId } = yield* createLearnedExam();
        const start = yield* startDuringWrite(
          examId,
          sql`delete from entries where id in (${dueEntryId}, ${firstReviewEntryId})`,
        );
        expect(start._tag === 'Failure' && start.failure).toBeInstanceOf(
          ExamStateError,
        );
        const exam = yield* service.get(examId);
        expect(exam.rounds).toEqual([]);
      }),
    );
  });

  it('starts a round after every other round of the test', async () => {
    await runExamTest(
      Effect.gen(function* () {
        const service = yield* ExamService;
        const sql = yield* Database;
        const { examId } = yield* createLearnedExam();
        // A round stored while the new start waited for the lock starts
        // after the new start's transaction began. With no cards, it is
        // finished.
        const [stored] = yield* sql<{ readonly id: string }>`
          insert into exam_rounds (exam_id, started_at)
          values (${examId}, now() + interval '1 minute')
          returning id
        `;
        const started = yield* service.startRound({ examId, replacing: null });
        const exam = yield* service.get(examId);
        expect(exam.openRound?.id).toBe(started.roundId);
        expect(exam.rounds.map((round) => round.id)).toEqual([
          started.roundId,
          stored?.id,
        ]);
        // Later, not tied and sorted by ID.
        const [order] = yield* sql<{ readonly later: boolean }>`
          select n.started_at > s.started_at as later
          from exam_rounds n, exam_rounds s
          where n.id = ${started.roundId} and s.id = ${stored?.id ?? null}
        `;
        expect(order?.later).toBeTrue();
      }),
    );
  });
});
