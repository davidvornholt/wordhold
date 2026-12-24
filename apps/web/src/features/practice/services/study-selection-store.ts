import { Database } from '@wordhold/db/client';
import { Context, Effect, Layer } from 'effect';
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

export class StudySelectionStore extends Context.Service<
  StudySelectionStore,
  {
    // Keeps only the words of the course. Undefined when none of them is
    // there, such as when they were deleted meanwhile.
    readonly save: (
      data: SaveStudySelectionData,
    ) => Effect.Effect<string | undefined, PracticeDatabaseError>;
    readonly exists: (
      courseId: string,
      selectionId: string,
    ) => Effect.Effect<boolean, PracticeDatabaseError>;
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
      }: SaveStudySelectionData) =>
        sql
          .withTransaction(
            Effect.gen(function* () {
              yield* sql`
                delete from study_selections
                where created_at < now() - make_interval(days => ${retentionDays})
              `;
              const rows = yield* sql<{ readonly id: string }>`
                insert into study_selections (course_id, entry_ids, directions)
                select ${courseId}, array_agg(e.id order by e.id),
                  ${directions === undefined ? null : `{${directions.join(',')}}`}::answer_direction[]
                from entries e
                where e.course_id = ${courseId}
                  and e.id = any(${`{${entryIds.join(',')}}`}::uuid[])
                having count(*) > 0
                returning id
              `;
              return rows[0]?.id;
            }),
          )
          .pipe(Effect.mapError(databaseError('save study selection')));
      const exists = (courseId: string, selectionId: string) =>
        sql<{ readonly found: boolean }>`
          select exists(
            select 1 from study_selections
            where id = ${selectionId} and course_id = ${courseId}
          ) as found
        `.pipe(
          Effect.map((rows) => rows[0]?.found === true),
          Effect.mapError(databaseError('find study selection')),
        );
      return { save, exists };
    }),
  );
}
