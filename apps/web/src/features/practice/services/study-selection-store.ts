import { Database } from '@wordhold/db/client';
import { Context, Effect, Layer } from 'effect';
import { relationDirectionArray } from '../../../shared/session/vocabulary-selection';
import { PracticeDatabaseError } from '../errors/practice-errors';
import type { SaveStudySelectionData } from '../schemas/study-selection';

// How long a saved selection stays openable, such as from the browser's
// history. Each save deletes the older ones, so the table stays small.
const retentionDays = 30;

const databaseError = (operation: string) => (cause: unknown) =>
  new PracticeDatabaseError({
    operation,
    cause,
    message: 'Die Auswahl konnte nicht geladen werden.',
  });

// What the study screen needs to know about a saved selection beyond its
// words: whether learning has to use directions the test doesn't ask,
// because it asks synonyms or antonyms and the course learns none of the
// translation directions it asks.
export type StudySelectionInfo = {
  readonly learnsUnaskedDirections: boolean;
  // The cards it asks that are not learned yet. Learning such a selection
  // also covers directions it doesn't ask, so the learning pass can't count
  // them.
  readonly unlearnedCards: number;
};

export class StudySelectionStore extends Context.Service<
  StudySelectionStore,
  {
    // Keeps only the words of the course, and only the given cards of those
    // words. Undefined when none of them is there, such as when they were
    // deleted meanwhile.
    readonly save: (
      data: SaveStudySelectionData,
    ) => Effect.Effect<string | undefined, PracticeDatabaseError>;
    // Undefined once none of its words is left, so it selects nothing.
    readonly find: (
      courseId: string,
      selectionId: string,
    ) => Effect.Effect<StudySelectionInfo | undefined, PracticeDatabaseError>;
  }
>()('wordhold/StudySelectionStore') {
  static readonly live = Layer.effect(
    StudySelectionStore,
    Effect.gen(function* () {
      const sql = yield* Database;
      const save = ({
        courseId,
        entryIds,
        directions,
        cardIds,
      }: SaveStudySelectionData) =>
        sql
          .withTransaction(
            Effect.gen(function* () {
              yield* sql`
                delete from study_selections
                where created_at < now() - make_interval(days => ${retentionDays})
              `;
              const asked =
                cardIds === undefined ? null : `{${cardIds.join(',')}}`;
              // Given cards that are all gone save nothing, because a null
              // `card_ids` would open every card of the words.
              const rows = yield* sql<{ readonly id: string }>`
                with kept as (
                  select e.id from entries e
                  where e.course_id = ${courseId}
                    and e.id = any(${`{${entryIds.join(',')}}`}::uuid[])
                ), kept_cards as (
                  select c.id from cards c
                  where c.id = any(${asked}::uuid[])
                    and c.entry_id in (select id from kept)
                )
                insert into study_selections (
                  course_id, entry_ids, directions, card_ids
                )
                select ${courseId},
                  (select array_agg(id order by id) from kept),
                  ${directions === undefined ? null : `{${directions.join(',')}}`}::answer_direction[],
                  (select array_agg(id order by id) from kept_cards)
                where exists (select 1 from kept)
                  and (${asked}::uuid[] is null
                    or exists (select 1 from kept_cards))
                returning id
              `;
              return rows[0]?.id;
            }),
          )
          .pipe(Effect.mapError(databaseError('save study selection')));
      const find = (courseId: string, selectionId: string) =>
        sql<StudySelectionInfo>`
          select coalesce(
              s.directions && ${relationDirectionArray}::answer_direction[]
                and not (s.directions && co.directions),
              false
            ) as "learnsUnaskedDirections",
            (
              select count(*)::int from cards c
              join entries e on e.id = c.entry_id
              where e.id = any(s.entry_ids) and e.course_id = s.course_id
                and c.introduced_at is null
                and (s.directions is null or c.direction = any(s.directions))
                and (s.card_ids is null or c.id = any(s.card_ids))
            ) as "unlearnedCards"
          from study_selections s
          join courses co on co.id = s.course_id
          where s.id = ${selectionId} and s.course_id = ${courseId}
            and exists (
              select 1 from entries e
              where e.id = any(s.entry_ids) and e.course_id = s.course_id
            )
        `.pipe(
          Effect.map((rows) => rows[0]),
          Effect.mapError(databaseError('find study selection')),
        );
      return { save, find };
    }),
  );
}
