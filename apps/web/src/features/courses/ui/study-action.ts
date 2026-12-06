import type { AnswerDirection } from '@wordhold/db/schema/directions';
import type { VocabularyEntry } from '../schemas/course-units';
import type { VocabularyFilter } from '../schemas/vocabulary-search';
import { hasLearnedCards, hasOpenLearning } from './vocabulary-schedule-status';

export type StudyIntent = 'learn' | 'practice';

// One way to study the selected entries, as the selection bar offers it.
export type StudyAction = {
  readonly entryIds: ReadonlyArray<string>;
  readonly intent: StudyIntent;
  // The bar's leading action.
  readonly primary: boolean;
  // The list's filter and place as the selection was made, so the study
  // screen leads back to the same view.
  readonly list: {
    readonly filter: VocabularyFilter;
    readonly place: string | undefined;
  };
};

// What the bar's actions say. The bar names the selection itself, so an
// action says only what to do with it, which keeps the bar short on a phone.
// Its full name stays for assistive technology.
export const studyActionLabels: Record<
  StudyIntent,
  { readonly label: string; readonly name: string }
> = {
  learn: { label: 'Kennenlernen', name: 'Auswahl kennenlernen' },
  practice: { label: 'Üben', name: 'Auswahl üben' },
};

// Practice asks only what has been learned or skipped, so a selection with
// directions still open offers learning them as well. Learning leads, since
// it ends in practice anyway.
export const studyIntents = (
  entries: ReadonlyArray<VocabularyEntry>,
  enabledDirections: ReadonlyArray<AnswerDirection>,
): ReadonlyArray<StudyIntent> => [
  ...(hasOpenLearning(entries, enabledDirections) ? (['learn'] as const) : []),
  ...(hasLearnedCards(entries, enabledDirections)
    ? (['practice'] as const)
    : []),
];
