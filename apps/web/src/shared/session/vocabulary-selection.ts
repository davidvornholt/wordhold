import type { Database } from '@wordhold/db/client';
import { Schema } from 'effect';
import { Uuid } from '../validate/uuid';

// The words of one place: a unit's, or the words that live directly in a
// book. A book's units are selected on their own.
export const PlaceSelection = Schema.Union([
  Schema.Struct({ bookId: Uuid }),
  Schema.Struct({ unitId: Uuid }),
]);

export type PlaceSelectionData = typeof PlaceSelection.Type;

// A place, or words picked by hand and saved as a study selection, whose ID
// stands in for them because their entry IDs could outgrow a request.
export const VocabularySelection = Schema.Union([
  ...PlaceSelection.members,
  Schema.Struct({ selectionId: Uuid }),
]);

export type VocabularySelectionData = typeof VocabularySelection.Type;

// Matches the selected rows of `entries e`.
export const selectedEntries = (
  sql: Database,
  selection: VocabularySelectionData,
) => {
  if ('bookId' in selection) {
    return sql`e.book_id = ${selection.bookId} and e.unit_id is null`;
  }
  if ('unitId' in selection) {
    return sql`e.unit_id = ${selection.unitId}`;
  }
  // The callers limit `e` to one course, so a selection saved for another
  // course matches nothing.
  return sql`e.id in (
    select unnest(s.entry_ids) from study_selections s
    where s.id = ${selection.selectionId}
  )`;
};

// Matches the cards `c` of the selected rows that the selection asks: a saved
// selection may be limited to a test's directions.
export const selectedDirections = (
  sql: Database,
  selection: VocabularySelectionData,
) =>
  'selectionId' in selection
    ? sql`not exists (
        select 1 from study_selections s
        where s.id = ${selection.selectionId}
          and s.directions is not null
          and c.direction <> all(s.directions)
      )`
    : sql`true`;
