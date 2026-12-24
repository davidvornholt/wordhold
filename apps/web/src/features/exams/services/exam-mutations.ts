import type { Database } from '@wordhold/db/client';
import type { CourseKind } from '@wordhold/db/schema/courses';
import type { AnswerDirection } from '@wordhold/db/schema/directions';
import { Effect } from 'effect';
import { ExamDatabaseError } from '../errors/exam-errors';
import type {
  CreateExamData,
  StartExamRoundData,
  UpdateExamData,
} from '../schemas/exam-models';
import { uuidArray } from './exam-reads';

// Why words or directions were refused: a word outside the course, which
// includes one deleted meanwhile, or a direction the course has no cards in.
type InputProblem = 'foreign-entries' | 'invalid-directions';

export type CreateExamResult =
  | { readonly kind: 'created'; readonly examId: string }
  | { readonly kind: 'course-missing' }
  | { readonly kind: InputProblem };

export type UpdateExamResult =
  | { readonly kind: 'updated' }
  | { readonly kind: 'exam-missing' }
  | { readonly kind: InputProblem };

export type StartRoundResult =
  | { readonly kind: 'started'; readonly roundId: string }
  | { readonly kind: 'exam-missing' }
  | { readonly kind: 'nothing-learned' }
  | { readonly kind: 'round-open' };

const databaseError =
  (operation: string, message: string) => (cause: unknown) =>
    new ExamDatabaseError({ operation, cause, message });

const saveFailed = 'Der Test konnte nicht gespeichert werden.';

// A subject or collection asks its entries one way only. Each direction of a
// language course has cards: a word's synonyms and antonyms have theirs once
// it has such a list.
const fitsCourse = (
  kind: CourseKind,
  directions: ReadonlyArray<AnswerDirection>,
) =>
  kind === 'language' ||
  directions.every((direction) => direction === 'to_native');

// The values are enum names the request schema already validated, written as
// one literal so the driver does not decide how the array is shaped.
const directionsLiteral = (directions: ReadonlyArray<AnswerDirection>) =>
  `{${directions.join(',')}}`;

// Every entry has to be one of the course's; otherwise nothing changes.
const entriesFit = (
  sql: Database,
  courseId: string,
  entryIds: ReadonlyArray<string>,
) =>
  sql<{ readonly count: number }>`
    select count(*)::int as count from entries
    where id = any(${uuidArray(entryIds)}::uuid[]) and course_id = ${courseId}
  `.pipe(Effect.map((rows) => rows[0]?.count === entryIds.length));

const insertEntries = (
  sql: Database,
  examId: string,
  entryIds: ReadonlyArray<string>,
) =>
  sql`
    insert into exam_entries (exam_id, entry_id)
    select ${examId}, unnest(${uuidArray(entryIds)}::uuid[])
  `;

// The course row is shared-locked so it cannot be deleted halfway.
export const createExam = (sql: Database, input: CreateExamData) =>
  sql
    .withTransaction(
      Effect.gen(function* () {
        const [course] = yield* sql<{ readonly kind: CourseKind }>`
          select kind from courses where id = ${input.courseId} for share
        `;
        if (course === undefined) {
          return { kind: 'course-missing' } as const;
        }
        if (!fitsCourse(course.kind, input.directions)) {
          return { kind: 'invalid-directions' } as const;
        }
        if (!(yield* entriesFit(sql, input.courseId, input.entryIds))) {
          return { kind: 'foreign-entries' } as const;
        }
        // A repeat of a stored fill hits the unique index (a twin that is
        // still running makes this insert wait for its commit) and gets the
        // stored test back, with its words untouched.
        const [exam] = yield* sql<{ readonly id: string }>`
          insert into exams (course_id, name, directions, submission_id)
          values (
            ${input.courseId}, ${input.name},
            ${directionsLiteral(input.directions)}::answer_direction[],
            ${input.submissionId ?? null}
          )
          on conflict (course_id, submission_id) do nothing
          returning id
        `;
        if (exam === undefined) {
          const [stored] = yield* sql<{ readonly id: string }>`
            select id from exams
            where course_id = ${input.courseId}
              and submission_id = ${input.submissionId ?? null}
          `;
          if (stored === undefined) {
            return yield* Effect.die(new Error('The test was not inserted.'));
          }
          return { kind: 'created', examId: stored.id } as const;
        }
        yield* insertEntries(sql, exam.id, input.entryIds);
        return { kind: 'created', examId: exam.id } as const;
      }),
    )
    .pipe(Effect.mapError(databaseError('create exam', saveFailed)));

// Locks the test like a new round does, so a round never starts from half
// an edit.
export const updateExam = (sql: Database, input: UpdateExamData) =>
  sql
    .withTransaction(
      Effect.gen(function* () {
        const [exam] = yield* sql<{
          readonly courseId: string;
          readonly kind: CourseKind;
        }>`
          select x.course_id as "courseId", co.kind
          from exams x join courses co on co.id = x.course_id
          where x.id = ${input.examId}
          for update of x
        `;
        if (exam === undefined) {
          return { kind: 'exam-missing' } as const;
        }
        if (!fitsCourse(exam.kind, input.directions)) {
          return { kind: 'invalid-directions' } as const;
        }
        if (!(yield* entriesFit(sql, exam.courseId, input.entryIds))) {
          return { kind: 'foreign-entries' } as const;
        }
        yield* sql`
          update exams
          set name = ${input.name},
            directions = ${directionsLiteral(input.directions)}::answer_direction[]
          where id = ${input.examId}
        `;
        yield* sql`delete from exam_entries where exam_id = ${input.examId}`;
        yield* insertEntries(sql, input.examId, input.entryIds);
        return { kind: 'updated' } as const;
      }),
    )
    .pipe(Effect.mapError(databaseError('update exam', saveFailed)));

// The answers given in its rounds stay in the review log as ordinary
// practice.
export const deleteExam = (sql: Database, examId: string) =>
  sql<{ readonly id: string }>`
    delete from exams where id = ${examId} returning id
  `.pipe(
    Effect.map((rows) => rows.length > 0),
    Effect.mapError(
      databaseError('delete exam', 'Der Test konnte nicht gelöscht werden.'),
    ),
  );

// The test's cards in its directions that have been learned.
const learnedCards = (sql: Database, examId: string) => sql<{
  readonly id: string;
}>`
  select c.id
  from exams x
  join exam_entries xe on xe.exam_id = x.id
  join cards c on c.entry_id = xe.entry_id and c.direction = any(x.directions)
  where x.id = ${examId} and c.introduced_at is not null
`;

// The open round as `openRound` in exam-results.ts defines it.
const openRoundId = (sql: Database, examId: string) =>
  sql<{ readonly id: string }>`
    select r.id
    from (
      select id from exam_rounds where exam_id = ${examId}
      order by started_at desc, id desc
      limit 1
    ) r
    where exists (
      select 1 from exam_round_cards rc
      where rc.round_id = r.id
        and not exists (
          select 1 from reviews rv
          where rv.exam_round_id = rc.round_id and rv.card_id = rc.card_id
        )
    )
  `.pipe(Effect.map(([round]) => round?.id ?? null));

// A round asks every learned card of the test, and gives up the open round
// only when that is the one the learner agreed to give up. The lock keeps an
// edit of the test or another start from landing between the checks and
// writing the round down. It is taken in a statement of its own, because a
// statement reads the other tables as they were when it began, so checks in
// the locking statement could see the test from before the edit it waited
// for.
export const startExamRound = (
  sql: Database,
  { examId, replacing }: StartExamRoundData,
) =>
  sql
    .withTransaction(
      Effect.gen(function* () {
        const [exam] = yield* sql`
          select id from exams where id = ${examId} for update
        `;
        if (exam === undefined) {
          return { kind: 'exam-missing' } as const;
        }
        const open = yield* openRoundId(sql, examId);
        if (open !== null && open !== replacing) {
          return { kind: 'round-open' } as const;
        }
        // Deleting a word deletes its cards without locking the test, so
        // the cards are locked until the round holds them. A card deleted
        // while this waits drops out instead of failing the insert below.
        const cards = yield* sql<{ readonly id: string }>`
          ${learnedCards(sql, examId)} for key share of c
        `;
        if (cards.length === 0) {
          return { kind: 'nothing-learned' } as const;
        }
        // `now()` is when the transaction began, which can be before a round
        // that was stored while this start waited for the lock. Rounds sort by
        // their start, and only the newest can be continued, so a new round
        // starts after every other round of the test.
        const [round] = yield* sql<{ readonly id: string }>`
          insert into exam_rounds (exam_id, started_at)
          values (
            ${examId},
            greatest(
              clock_timestamp(),
              (
                select max(started_at) + interval '1 microsecond'
                from exam_rounds where exam_id = ${examId}
              )
            )
          )
          returning id
        `;
        if (round === undefined) {
          return yield* Effect.die(new Error('The round was not inserted.'));
        }
        yield* sql`
          insert into exam_round_cards (round_id, card_id)
          select ${round.id}, unnest(${uuidArray(cards.map((card) => card.id))}::uuid[])
        `;
        return { kind: 'started', roundId: round.id } as const;
      }),
    )
    .pipe(
      Effect.mapError(
        databaseError(
          'start exam round',
          'Die Testrunde konnte nicht gestartet werden.',
        ),
      ),
    );
