import type { CourseKind, LanguageCode } from '@wordhold/db/schema/courses';
import { normalizeAnswerForComparison } from '../../../shared/grading/normalize';
import { holdUntil } from '../../../shared/letters/hold';
import { standsOnOneLine } from '../../../shared/letters/line-size';
import { StandingWord } from '../../../shared/letters/standing-word';
import { useIsNarrow } from '../../../shared/letters/use-is-narrow';
import {
  answerLineType,
  answerPageType,
} from '../../../shared/ui/field-styles';
import { WordLine } from '../../../shared/ui/word-line';
import type { FeedbackResult } from '../schemas/practice-models';

const lineTextClass = `${answerLineType} wrap-break-word hyphens-auto border-transparent`;
const pageClass = `${answerPageType} wrap-break-word hyphens-auto whitespace-pre-line border-transparent`;
// What follows the verdict comes in just after it.
const afterVerdict = 'animate-appear [animation-delay:var(--motion-base)]';

const repeatsBook = (expected: string, submitted: string): boolean =>
  normalizeAnswerForComparison(expected) ===
  normalizeAnswerForComparison(submitted);

// "Erwartet" beside "Richtig" would read as a correction, so a right word
// names the book's instead. Every word lives in a book, whether a textbook
// or a novel, so "Im Buch" fits both.
const bookLabel = (kind: CourseKind, correct: boolean): string => {
  if (kind === 'terms') {
    return 'Definition';
  }
  if (kind === 'texts') {
    return 'Text';
  }
  return correct ? 'Im Buch' : 'Erwartet';
};

type RecordProps = {
  readonly answerLanguage: LanguageCode;
  readonly kind: CourseKind;
  readonly result: FeedbackResult;
  readonly submittedAnswer: string;
};

// A word that was typed, standing where it was typed. A right answer locks
// into the hold its card now has: the letters hop and land as firmly as the
// card is remembered. An answer that could not be checked stays as typed.
const StandingAnswer = ({
  answerLanguage,
  result,
  submittedAnswer,
}: Omit<RecordProps, 'kind'>) => {
  const narrow = useIsNarrow();
  const spoken = (
    <span className="sr-only">
      Deine Antwort: <span lang={answerLanguage}>{submittedAnswer}</span>
    </span>
  );
  if (!standsOnOneLine(submittedAnswer, narrow)) {
    return (
      <p className={lineTextClass}>
        <span className="sr-only">Deine Antwort: </span>
        <span lang={answerLanguage}>{submittedAnswer}</span>
      </p>
    );
  }
  const locks = result.graded && result.stored;
  return (
    <div>
      {spoken}
      <WordLine fits={[submittedAnswer]}>
        <span
          aria-hidden="true"
          className="word-line-stand"
          data-answer-word=""
        >
          <StandingWord
            entrance={locks ? 'lock' : undefined}
            hold={
              locks ? holdUntil(result.schedule.dueAt, new Date()) : 'typed'
            }
            lang={answerLanguage}
            silent={true}
            text={submittedAnswer}
          />
        </span>
      </WordLine>
    </div>
  );
};

// The learner's answer where it was written, once it is judged and was not
// a missed word: a word stands on its line, a definition or text stays a
// paragraph. A wrong definition is only dimmed, since most of it is usually
// right; the definition to copy comes after the verdict.
export const AnswerRecord = ({
  answerLanguage,
  kind,
  result,
  submittedAnswer,
}: RecordProps) => {
  const wrong = result.graded && !result.correct;
  if (wrong && submittedAnswer.trim() === '') {
    return null;
  }
  if (kind === 'language' && !wrong) {
    return (
      <StandingAnswer
        answerLanguage={answerLanguage}
        result={result}
        submittedAnswer={submittedAnswer}
      />
    );
  }
  return kind === 'language' ? (
    <p className={`${lineTextClass} text-muted-foreground`}>
      <span className="sr-only">Deine Antwort: </span>
      <span lang={answerLanguage}>{submittedAnswer}</span>
    </p>
  ) : (
    <p
      className={`${pageClass} ${wrong ? 'text-muted-foreground' : ''}`}
      lang={answerLanguage}
    >
      <span className="sr-only">Deine Antwort: </span>
      {submittedAnswer}
    </p>
  );
};

// The book's word on a shelf of its own, or as text where it is too long
// to stand at this size.
const BookWord = ({
  answerLanguage,
  text,
}: {
  readonly answerLanguage: LanguageCode;
  readonly text: string;
}) =>
  standsOnOneLine(text, true) ? (
    <span className="shelf inline-flex items-end ps-[0.03em] pe-[0.1em] text-[1.75rem] sm:text-[2.25rem]">
      <StandingWord
        compact={true}
        hold="firm"
        lang={answerLanguage}
        text={text}
      />
    </span>
  ) : (
    <span
      className="wrap-break-word min-w-0 hyphens-auto font-word text-2xl"
      lang={answerLanguage}
    >
      {text}
    </span>
  );

// The book's answer under the verdict, with a label, where the learner's
// answer was not judged wrong and differs from it: "Im Buch" beside a right
// answer, "Erwartet" beside one that could not be checked.
export const BookAnswer = ({
  answerLanguage,
  kind,
  result,
  submittedAnswer,
}: RecordProps) => {
  const expected = result.expectedAnswer;
  if (
    (result.graded && !result.correct) ||
    repeatsBook(expected, submittedAnswer)
  ) {
    return null;
  }
  const label = bookLabel(kind, result.graded);
  return kind === 'language' ? (
    <p
      className={`flex flex-wrap items-baseline gap-x-3 gap-y-1 pt-1 pb-2 ${afterVerdict}`}
    >
      <span>{`${label}: `}</span>
      <BookWord answerLanguage={answerLanguage} text={expected} />
    </p>
  ) : (
    <div className={`grid gap-1 ${afterVerdict}`}>
      <p className="eyebrow">{label}</p>
      <p
        className="wrap-break-word hyphens-auto whitespace-pre-line text-lg leading-8"
        lang={answerLanguage}
      >
        {expected}
      </p>
    </div>
  );
};

// The attempt at a missed word, struck through beside the verdict. It is
// drawn for the eye; MissedWordSummary reads it out.
export const StruckAttempt = ({
  answerLanguage,
  expected,
  submittedAnswer,
}: {
  readonly answerLanguage: LanguageCode;
  readonly expected: string;
  readonly submittedAnswer: string;
}) =>
  submittedAnswer.trim() === '' ||
  repeatsBook(expected, submittedAnswer) ? null : (
    <s
      aria-hidden="true"
      className="wrap-break-word min-w-0 font-word text-muted-foreground text-xl decoration-2"
      lang={answerLanguage}
    >
      {submittedAnswer}
    </s>
  );

// A missed word and what was typed for it, in words, at the start of the
// verdict. The line above shows both to the eye.
export const MissedWordSummary = ({
  answerLanguage,
  expected,
  submittedAnswer,
}: {
  readonly answerLanguage: LanguageCode;
  readonly expected: string;
  readonly submittedAnswer: string;
}) => (
  <span className="sr-only">
    {submittedAnswer.trim() === '' ? null : (
      <>
        Deine Antwort: <span lang={answerLanguage}>{submittedAnswer}</span>.{' '}
      </>
    )}
    Erwartet: <span lang={answerLanguage}>{expected}</span>.{' '}
  </span>
);
