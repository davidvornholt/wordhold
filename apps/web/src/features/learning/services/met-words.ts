import type { LanguageCode } from '@wordhold/db/schema/courses';
import type { CourseSubject } from '../../../shared/directions';
import type { Hold } from '../../../shared/letters/hold';
import { cardPrompt } from '../../../shared/practice/card-texts';
import { shelfText } from '../../../shared/practice/shelf-text';
import type { LearnItem } from '../schemas/learning-models';

// A word met in this learning pass, as it stands on the shelf of met words
// and at the end of the pass.
export type MetWord = {
  readonly entryId: string;
  // The word itself whichever way it was asked, the term of a definition,
  // the title of a text.
  readonly text: string;
  // The language of a word that is not German.
  readonly language: LanguageCode | undefined;
  // What a word means, in German. A definition or a text is too long to
  // stand under its term.
  readonly meaning: string | null;
};

// A word that was met and not practised yet stands as loosely as a word
// can.
export const MET_HOLD: Hold = 'shaky';

export const metWord = (item: LearnItem, subject: CourseSubject): MetWord =>
  subject.kind === 'language'
    ? {
        entryId: item.entryId,
        text: shelfText(item.targetText),
        language: subject.targetLanguage,
        meaning: item.nativeText,
      }
    : {
        entryId: item.entryId,
        text: shelfText(cardPrompt(item)),
        language: undefined,
        meaning: null,
      };
