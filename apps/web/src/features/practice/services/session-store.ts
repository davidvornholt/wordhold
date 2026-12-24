import { Database } from '@wordhold/db/client';
import { Context, Effect, Layer } from 'effect';
import { entryIsKnown } from '../../../shared/practice/known-entry';
import {
  cardRelatedWords,
  practisedDirections,
} from '../../../shared/practice/practised-directions';
import { readyCardsInNextSection } from '../../../shared/practice/session-policy';
import { sessionSectionSize } from '../../../shared/session/section-policy';
import {
  type PlaceSelectionData,
  selectedDirections,
  selectedEntries,
} from '../../../shared/session/vocabulary-selection';
import { PracticeDatabaseError } from '../errors/practice-errors';
import type { PracticeItem } from '../schemas/practice-models';
import type {
  SessionDirection,
  StudyRequestData,
} from '../schemas/session-request';

// Every query below requires `introduced_at`: a card is only asked once the
// entry behind it has been through the learning pass, or the learner skipped
// it. Asking about an entry the learner has never seen produces a failure that
// says nothing about memory, and FSRS would schedule the entry on that
// failure. A hand-picked selection is no exception.
//
// They all require the direction to be one the course still practises
// (`practisedDirections`) as well as the one picked for this sitting. The
// exception is a hand-picked selection, which may also ask a switched-off
// direction. A test round asks the cards fixed when it started, in the test's
// own directions. One returned to learning since then waits until it is
// learned again, and the round stays open for it.
// "Both" is passed as null, which the null check in each query turns into "no
// extra restriction"; the casts keep Postgres from having to guess the
// parameter's type when it is null.

type ItemRow = Omit<PracticeItem, 'example' | 'prompt'>;

type AvailabilityRow = {
  readonly due: number;
  readonly firstReviews: number;
  readonly nextDueAt: Date | null;
};

const chosenDirection = (direction: SessionDirection) =>
  direction === 'both' ? null : direction;

export class PracticeSessionStore extends Context.Service<
  PracticeSessionStore,
  {
    readonly loadScheduled: (
      courseId: string,
      direction: SessionDirection,
      place: PlaceSelectionData | null,
      now: Date,
    ) => Effect.Effect<
      {
        readonly items: ReadonlyArray<ItemRow>;
        readonly availability: {
          readonly due: number;
          readonly firstReviews: number;
          readonly ready: number;
          readonly nextDueAt: Date | null;
        };
      },
      PracticeDatabaseError
    >;
    readonly loadSelection: (
      request: StudyRequestData,
    ) => Effect.Effect<ReadonlyArray<ItemRow>, PracticeDatabaseError>;
    // The round's cards still learned and not yet answered in it.
    readonly loadExamRound: (
      roundId: string,
    ) => Effect.Effect<ReadonlyArray<ItemRow>, PracticeDatabaseError>;
  }
>()('wordhold/PracticeSessionStore') {
  static readonly live = Layer.effect(
    PracticeSessionStore,
    Effect.gen(function* () {
      const sql = yield* Database;
      const loadScheduled = (
        courseId: string,
        direction: SessionDirection,
        place: PlaceSelectionData | null,
        now: Date,
      ) => {
        const only = chosenDirection(direction);
        const inPlace =
          place === null ? sql`true` : selectedEntries(sql, place);
        return Effect.all(
          {
            items: sql<ItemRow>`
              select c.id as "cardId", c.revision, c.direction,
                e.id as "entryId", ${entryIsKnown(sql)} as "entryKnown",
                e.target_text as "targetText", e.native_text as "nativeText",
                ${cardRelatedWords(sql)} as "relatedWords",
                e.spelling_pitfalls as "spellingPitfalls",
                exists(select 1 from entry_audio a where a.entry_id = e.id) as "hasAudio"
              from cards c
              join entries e on e.id = c.entry_id
              join courses co on co.id = e.course_id
              where e.course_id = ${courseId}
                and ${inPlace}
                and c.introduced_at is not null
                and c.direction = any(${practisedDirections(sql)})
                and (${only}::answer_direction is null
                  or c.direction = ${only}::answer_direction)
                and (
                  c.state = 'new'
                  or (c.due_at is not null and c.due_at <= ${now})
                )
              order by (c.state = 'new') asc, c.due_at asc nulls last,
                e.created_at asc, c.direction asc
              limit ${sessionSectionSize}
            `,
            availability: sql<AvailabilityRow>`
              select
                count(*) filter (
                  where c.state <> 'new' and c.due_at is not null
                    and c.due_at <= ${now}
                )::int as due,
                count(*) filter (where c.state = 'new')::int as "firstReviews",
                min(c.due_at) filter (where c.due_at > ${now}) as "nextDueAt"
              from cards c
              join entries e on e.id = c.entry_id
              join courses co on co.id = e.course_id
              where e.course_id = ${courseId}
                and ${inPlace}
                and c.introduced_at is not null
                and c.direction = any(${practisedDirections(sql)})
                and (${only}::answer_direction is null
                  or c.direction = ${only}::answer_direction)
              group by e.course_id
            `,
          },
          { concurrency: 'unbounded' },
        ).pipe(
          Effect.map(({ items, availability }) => {
            const counts = availability.at(0) ?? {
              due: 0,
              firstReviews: 0,
              nextDueAt: null,
            };
            return {
              items,
              availability: {
                ...counts,
                ready: readyCardsInNextSection(counts.due, counts.firstReviews),
              },
            };
          }),
          Effect.mapError(
            (cause) =>
              new PracticeDatabaseError({
                operation: 'load practice session',
                cause,
                message: 'Die Übung konnte nicht geladen werden.',
              }),
          ),
        );
      };
      const loadSelection = ({
        courseId,
        direction,
        selection,
        includeSwitchedOff,
      }: StudyRequestData) => {
        const only = chosenDirection(direction);
        const selectionClause = selectedEntries(sql, selection);
        const askedClause = selectedDirections(sql, selection);
        return sql<ItemRow>`
          select c.id as "cardId", c.revision, c.direction,
            e.id as "entryId", ${entryIsKnown(sql)} as "entryKnown",
            e.target_text as "targetText", e.native_text as "nativeText",
            ${cardRelatedWords(sql)} as "relatedWords",
            e.spelling_pitfalls as "spellingPitfalls",
            exists(select 1 from entry_audio a where a.entry_id = e.id) as "hasAudio"
          from cards c
          join entries e on e.id = c.entry_id
          join courses co on co.id = e.course_id
          where e.course_id = ${courseId}
            and ${selectionClause}
            and ${askedClause}
            and c.introduced_at is not null
            and (${includeSwitchedOff}::boolean
              or c.direction = any(${practisedDirections(sql)}))
            and (${only}::answer_direction is null
              or c.direction = ${only}::answer_direction)
          order by c.due_at asc nulls last, e.created_at asc, c.direction asc
        `.pipe(
          Effect.mapError(
            (cause) =>
              new PracticeDatabaseError({
                operation: 'load selected practice',
                cause,
                message:
                  'Die ausgewählten Vokabeln konnten nicht geladen werden.',
              }),
          ),
        );
      };
      const loadExamRound = (roundId: string) =>
        sql<ItemRow>`
          select c.id as "cardId", c.revision, c.direction,
            e.id as "entryId", ${entryIsKnown(sql)} as "entryKnown",
            e.target_text as "targetText", e.native_text as "nativeText",
            ${cardRelatedWords(sql)} as "relatedWords",
            e.spelling_pitfalls as "spellingPitfalls",
            exists(select 1 from entry_audio a where a.entry_id = e.id) as "hasAudio"
          from exam_round_cards rc
          join cards c on c.id = rc.card_id
          join entries e on e.id = c.entry_id
          join courses co on co.id = e.course_id
          where rc.round_id = ${roundId}
            and c.introduced_at is not null
            and not exists (
              select 1 from reviews r
              where r.exam_round_id = rc.round_id and r.card_id = rc.card_id
            )
          order by e.created_at asc, c.direction asc
        `.pipe(
          Effect.mapError(
            (cause) =>
              new PracticeDatabaseError({
                operation: 'load test round',
                cause,
                message: 'Die Testrunde konnte nicht geladen werden.',
              }),
          ),
        );
      return { loadScheduled, loadSelection, loadExamRound } as const;
    }),
  );
}
