import type { Database } from '@wordhold/db/client';
import { relationDirections } from '@wordhold/db/schema/directions';
import { Schema } from 'effect';
import { Uuid } from '../validate/uuid';

// The words of one place: a unit's, or the words that live directly in a
// book. A book's units are selected on their own.
// For comparing with a stored direction array.
export const relationDirectionArray = `{${relationDirections.join(',')}}`;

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

// Matches the cards `c` of the selected rows that a saved selection limits
// itself to: the cards missed in a test's round.
const savedCards = (sql: Database, selectionId: string) =>
  sql`not exists (
    select 1 from study_selections s
    where s.id = ${selectionId}
      and s.card_ids is not null
      and c.id <> all(s.card_ids)
  )`;

// Matches the cards `c` of the selected rows that the selection asks: a saved
// selection may be limited to a test's directions or to certain cards.
export const selectedCards = (
  sql: Database,
  selection: VocabularySelectionData,
) =>
  'selectionId' in selection
    ? sql`not exists (
        select 1 from study_selections s
        where s.id = ${selection.selectionId}
          and s.directions is not null
          and c.direction <> all(s.directions)
      ) and ${savedCards(sql, selection.selectionId)}`
    : sql`true`;

// Matches the cards `c` of the selected rows that learning introduces. A
// test's synonym and antonym cards come free once their word is learned in
// any direction. So when a saved selection asks them and the course learns
// none of the translation directions it asks, such as for a test of only
// synonyms and antonyms, learning stays open in every direction the course
// learns.
export const learnedDirections = (
  sql: Database,
  selection: VocabularySelectionData,
) =>
  'selectionId' in selection
    ? sql`not exists (
        select 1 from study_selections s
        join courses co on co.id = s.course_id
        where s.id = ${selection.selectionId}
          and (s.directions && co.directions
            or not s.directions && ${relationDirectionArray}::answer_direction[])
          and c.direction <> all(s.directions)
      ) and ${savedCards(sql, selection.selectionId)}`
    : sql`true`;
