import { answerDirections } from '@wordhold/db/schema/directions';
import { Schema } from 'effect';
import { Uuid } from '../../../shared/validate/uuid';

// Words to study together, saved so the study screen's address can name them
// by one ID. A test's words carry its directions, and its mistakes the cards
// that were missed.
export const SaveStudySelection = Schema.Struct({
  courseId: Uuid,
  entryIds: Schema.Array(Uuid).check(Schema.isMinLength(1)),
  directions: Schema.optional(
    Schema.Array(Schema.Literals(answerDirections)).check(
      Schema.isMinLength(1),
    ),
  ),
  cardIds: Schema.optional(Schema.Array(Uuid).check(Schema.isMinLength(1))),
});

export type SaveStudySelectionData = typeof SaveStudySelection.Type;

export const decodeSaveStudySelection =
  Schema.decodeUnknownSync(SaveStudySelection);

const FindStudySelection = Schema.Struct({
  courseId: Uuid,
  selectionId: Uuid,
});

export const decodeFindStudySelection =
  Schema.decodeUnknownSync(FindStudySelection);
