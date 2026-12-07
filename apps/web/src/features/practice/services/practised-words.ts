import type { CourseKind, LanguageCode } from '@wordhold/db/schema/courses';
import { earliestDate } from '../../../shared/dates/learning-date';
import type { Hold } from '../../../shared/letters/hold';
import { holdUntil } from '../../../shared/letters/hold';
import { shelfText } from '../../../shared/practice/shelf-text';
import type {
  PracticeItem,
  ResolvedSubmitResult,
} from '../schemas/practice-models';

// A word of this sitting that was answered and graded, as it stands on the
// shelf of practised words and in the summary.
export type PractisedWord = {
  readonly entryId: string;
  readonly text: string;
  readonly language: LanguageCode;
  // The latest answer was right.
  readonly correct: boolean;
  // An answer in this sitting was wrong.
  readonly missed: boolean;
  // The earliest date on which one of its cards returns.
  readonly dueAt: Date | null;
  // The date each card of the word answered in this sitting returns, by
  // card, as its latest answer set it.
  readonly cardDueAts: ReadonlyMap<string, Date | null>;
};

// What a card is called for short: the word itself whichever way it was
// asked, the term of a definition, the title of a text.
const practisedText = (
  card: Pick<PracticeItem, 'targetText' | 'prompt'>,
  kind: CourseKind,
): string => shelfText(kind === 'language' ? card.targetText : card.prompt);

type Answered = {
  readonly card: Pick<
    PracticeItem,
    'cardId' | 'entryId' | 'targetText' | 'prompt'
  >;
  readonly kind: CourseKind;
  readonly language: LanguageCode;
  readonly result: ResolvedSubmitResult;
};

// The practised words after one more answer. An answer that could not be
// graded leaves them as they are. A word answered again, in the after-round
// or in its other direction, keeps its place, so it changes where it
// stands.
export const recordPractised = (
  words: ReadonlyArray<PractisedWord>,
  { card, kind, language, result }: Answered,
): ReadonlyArray<PractisedWord> => {
  if (!result.graded) {
    return words;
  }
  const before = words.find((known) => known.entryId === card.entryId);
  const cardDueAts = new Map(before?.cardDueAts).set(
    card.cardId,
    result.schedule.dueAt,
  );
  const word: PractisedWord = {
    entryId: card.entryId,
    text: practisedText(card, kind),
    language,
    correct: result.correct,
    missed: !result.correct || before?.missed === true,
    dueAt: earliestDate([...cardDueAts.values()]),
    cardDueAts,
  };
  return before === undefined
    ? [...words, word]
    : words.map((other) => (other === before ? word : other));
};

// The practised words that are done with for this sitting, which may stand
// where the learner sees them while answering. A word that is still to be
// asked, in the after-round or in its other direction, is left out: it
// would give its answer away.
export const settledWords = (
  words: ReadonlyArray<PractisedWord>,
  upcoming: ReadonlyArray<Pick<PracticeItem, 'entryId'>>,
): ReadonlyArray<PractisedWord> => {
  const asked = new Set(upcoming.map((card) => card.entryId));
  return words.filter((word) => !asked.has(word.entryId));
};

// How firmly a practised word stands: a word missed in this sitting does
// not hold yet, whatever its next date.
export const practisedHold = (word: PractisedWord, now: Date): Hold =>
  word.missed ? 'shaky' : holdUntil(word.dueAt, now);
