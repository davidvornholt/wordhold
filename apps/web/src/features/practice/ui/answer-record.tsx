import type { CourseKind, LanguageCode } from '@wordhold/db/schema/courses';
import { useLayoutEffect, useRef, useState } from 'react';
import { normalizeAnswerForComparison } from '../../../shared/grading/normalize';
import { fitsLine, standsOnOneLine } from '../../../shared/letters/line-size';
import {
  lettersLoaded,
  whenLettersReady,
} from '../../../shared/letters/metrics';
import { StandingWord } from '../../../shared/letters/standing-word';
import { TypedWord } from '../../../shared/letters/typed-line';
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
// names the book's instead.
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

// A word that was typed, standing where and as it was typed. Nothing about
// it moves when it is judged: a right word holds. How firmly its card is
// now remembered is said under it, and shown once it stands on the shelf of
// practised words. Only an answer too wide for its line even at the line's
// smallest size, which scrolled while it was typed, is set as text that
// wraps, so that all of it can be read.
const StandingAnswer = ({
  answerLanguage,
  submittedAnswer,
}: Pick<RecordProps, 'answerLanguage' | 'submittedAnswer'>) => {
  const lineRef = useRef<HTMLDivElement>(null);
  const [tooWide, setTooWide] = useState(false);
  // Before the browser paints the line, so a text that is too wide for it
  // is never seen cut off. The letters are measured in the typeface, which
  // has loaded for what was just typed. A judged answer does not change.
  useLayoutEffect(() => {
    let live = true;
    const measure = () => {
      const line = lineRef.current?.querySelector<HTMLElement>('.word-line');
      if (live && line && !fitsLine(line, submittedAnswer, 'typed')) {
        setTooWide(true);
      }
    };
    if (lettersLoaded(submittedAnswer)) {
      measure();
    } else {
      whenLettersReady(submittedAnswer, measure);
    }
    return () => {
      live = false;
    };
  }, [submittedAnswer]);
  if (tooWide) {
    return (
      <p className={lineTextClass}>
        <span className="sr-only">Deine Antwort: </span>
        <span lang={answerLanguage}>{submittedAnswer}</span>
      </p>
    );
  }
  return (
    <div ref={lineRef}>
      <span className="sr-only">
        Deine Antwort: <span lang={answerLanguage}>{submittedAnswer}</span>
      </span>
      <WordLine fits={[submittedAnswer]}>
        <TypedWord text={submittedAnswer} />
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
    // It takes what room the verdict leaves on its row and is cut short
    // where that is too little, so the row never needs a second line and
    // the key under it keeps its place.
    <s
      aria-hidden="true"
      className="min-w-0 max-w-max shrink grow basis-0 truncate font-word text-muted-foreground text-xl decoration-2"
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
