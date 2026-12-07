import type { CourseKind, LanguageCode } from '@wordhold/db/schema/courses';
import type { ReactNode } from 'react';
import type { SoundControl } from '../../../shared/audio/use-pronunciation-audio';
import {
  formatLearningDate,
  formatReturn,
} from '../../../shared/dates/learning-date';
import { useOwnerTimeZone } from '../../../shared/dates/owner-time-zone';
import {
  compareRecitation,
  type Recitation,
} from '../../../shared/grading/recitation';
import { KeyPointList } from '../../../shared/ui/key-point-list';
import { SoundButton } from '../../../shared/ui/sound-button';
import { Unfold } from '../../../shared/ui/unfold';
import type { FeedbackResult } from '../schemas/practice-models';
import {
  AnswerRecord,
  BookAnswer,
  MissedWordSummary,
  StruckAttempt,
} from './answer-record';
import { RecitationCount, RecitationFeedback } from './recitation-feedback';

type StoredResult = Extract<
  FeedbackResult,
  { readonly graded: true; readonly stored: true }
>;

export type FeedbackPanelProps = {
  readonly busy: boolean;
  // Links the "Weiter" action to the verdict as its description.
  readonly id: string;
  readonly result: FeedbackResult;
  readonly submittedAnswer: string;
  // Whether speech recognition wrote the answer.
  readonly dictated: boolean;
  readonly word: SoundControl | null;
  readonly repeated: boolean;
  readonly skipped: boolean;
  // The language of the expected answer, for hyphenation and speech.
  readonly answerLanguage: LanguageCode;
  readonly kind: CourseKind;
  // The field a missed answer is written out on, or null.
  readonly retype: ReactNode;
  // What the last copy of a missed definition or text got wrong, or null
  // before one was checked. A word's is in WordNotes.
  readonly retypeMessage: string | null;
};

// A recited text with a few mistakes still counts, but not as right.
const feedbackHeading = (
  result: FeedbackResult,
  recitation: Recitation | null,
  repeated: boolean,
  skipped: boolean,
): string => {
  if (!result.graded) {
    return result.message;
  }
  if (!result.correct) {
    return skipped ? 'Nicht gewusst' : 'Noch nicht sicher';
  }
  if (recitation !== null && recitation.mistakes > 0) {
    return 'Fast richtig';
  }
  return repeated ? 'Diesmal richtig' : 'Richtig';
};

// When the card comes back, as a distance: "kommt morgen wieder". An early
// answer to a card not yet due leaves its plan as it was, which the note
// says, so the extra round does not look wasted.
const ReturnNote = ({
  result,
  timeZone,
}: {
  readonly result: StoredResult;
  readonly timeZone: string;
}) => {
  const { advanced, dueAt } = result.schedule;
  if (dueAt === null) {
    return <span> · kein weiterer Termin</span>;
  }
  return (
    <span>
      {result.correct && !advanced
        ? ' · Zusätzliche Übung, kommt wie geplant '
        : ' · kommt '}
      <time
        dateTime={dueAt.toISOString()}
        title={formatLearningDate(dueAt, timeZone)}
      >
        {formatReturn(dueAt, timeZone)}
      </time>{' '}
      wieder
    </span>
  );
};

// What the judge found: the key points of a definition, its explanation, and
// whether the answer now counts as an alternative. An answer in other words
// than the book's comes without an explanation, which would read as a
// rejection.
export const JudgeNotes = ({
  result,
}: {
  readonly result: Extract<FeedbackResult, { readonly graded: true }>;
}) => (
  <>
    {result.keyPoints === null ? null : (
      <KeyPointList items={result.keyPoints} titled={false} />
    )}
    {result.explanation === null ? null : (
      <p className="max-w-[44em] text-muted-foreground">{result.explanation}</p>
    )}
    {result.acceptedAsAlternative ? (
      <p className="max-w-[44em] text-muted-foreground">
        Deine Antwort wurde als gültige Alternative gespeichert.
      </p>
    ) : null}
  </>
);

type VerdictProps = Pick<
  FeedbackPanelProps,
  'answerLanguage' | 'result' | 'submittedAnswer' | 'word'
> & {
  readonly heading: string;
  // A word was missed: the struck attempt follows the verdict.
  readonly missed: boolean;
};

// The verdict under the line: what the answer was worth and when the card
// returns, then the missed attempt struck through and the word to listen
// to. It takes the row kept free for it before the answer was checked, so
// the key under it keeps its place as long as the verdict fits one line.
// Whatever else there is to say about a word stands under the key
// (WordNotes).
const Verdict = ({
  answerLanguage,
  heading,
  missed,
  result,
  submittedAnswer,
  word,
}: VerdictProps) => {
  const timeZone = useOwnerTimeZone();
  return (
    <div className="flex min-h-9 animate-appear flex-wrap items-center gap-x-5 text-[1.0625rem] sm:text-lg">
      <p>
        <span className="font-bold">{heading}</span>
        {result.graded && result.stored ? (
          <ReturnNote result={result} timeZone={timeZone} />
        ) : null}
      </p>
      {missed ? (
        <StruckAttempt
          answerLanguage={answerLanguage}
          expected={result.expectedAnswer}
          submittedAnswer={submittedAnswer}
        />
      ) : null}
      {word === null ? null : <SoundButton label="Wort anhören" sound={word} />}
    </div>
  );
};

// What follows the verdict of a definition or a text: the book's wording
// where the answer stands above the verdict, and what the judge found.
const PageNotes = ({
  record,
  recorded,
}: {
  readonly record: Pick<
    FeedbackPanelProps,
    'answerLanguage' | 'kind' | 'result' | 'submittedAnswer'
  >;
  readonly recorded: boolean;
}) => (
  <>
    {recorded ? <BookAnswer {...record} /> : null}
    {record.result.graded ? <JudgeNotes result={record.result} /> : null}
  </>
);

// A missed definition or text is copied after the verdict, whose key points
// or marked mistakes say what to look out for while copying.
const CopyBelow = ({
  retype,
  message,
}: {
  readonly retype: ReactNode;
  readonly message: string | null;
}) => (
  <Unfold>
    <div className="flex flex-col gap-2 pt-7 sm:pt-9">
      {retype}
      {message === null ? null : (
        <p className="font-[650]" role="status">
          {message}
        </p>
      )}
    </div>
  </Unfold>
);

// What became of the answer, where the field was once it is judged: the
// answer itself on its line, and under it the verdict and when the card
// returns, which "Weiter" reads out as its description. A word's card ends
// there (the rest is in WordNotes). A definition or a text goes on with the
// book's wording and what the judge found, and a recited text shows the
// original with every mistake marked in place.
//
// A missed answer is written out before the card moves on. A word is
// written on the very line it was answered on, where the right word now
// stands, so the verdict follows the line.
export const FeedbackPanel = ({
  busy,
  id,
  result,
  submittedAnswer,
  dictated,
  word,
  repeated,
  skipped,
  answerLanguage,
  kind,
  retype,
  retypeMessage,
}: FeedbackPanelProps) => {
  const recitation =
    kind === 'texts' && result.graded && !skipped
      ? compareRecitation(result.expectedAnswer, submittedAnswer, { dictated })
      : null;
  const missedWord = kind === 'language' && retype !== null;
  const record = { answerLanguage, kind, result, submittedAnswer };
  // The answer as it was given stands above the verdict, unless the right
  // word has taken its line or a recited text is marked in place.
  const recorded = !missedWord && recitation === null;

  return (
    // The verdict stands as far under the line a word is copied on as under
    // an answer that stands, so the key under it keeps its place.
    <div className={`flex flex-col ${missedWord ? 'gap-2' : ''}`}>
      {missedWord ? retype : null}
      <div
        aria-busy={busy}
        aria-live="polite"
        className="flex flex-col gap-2"
        id={id}
        role="status"
      >
        {missedWord ? (
          <MissedWordSummary
            answerLanguage={answerLanguage}
            expected={result.expectedAnswer}
            submittedAnswer={submittedAnswer}
          />
        ) : null}
        {recorded ? <AnswerRecord {...record} /> : null}
        {recitation === null ? null : (
          <RecitationFeedback
            original={result.expectedAnswer}
            recitation={recitation}
          />
        )}
        <Verdict
          answerLanguage={answerLanguage}
          heading={feedbackHeading(result, recitation, repeated, skipped)}
          missed={missedWord}
          result={result}
          submittedAnswer={submittedAnswer}
          word={word}
        />
        {recitation === null ? null : (
          <RecitationCount recitation={recitation} />
        )}
        {kind === 'language' ? null : (
          <PageNotes record={record} recorded={recorded} />
        )}
      </div>
      {missedWord || retype === null ? null : (
        <CopyBelow message={retypeMessage} retype={retype} />
      )}
    </div>
  );
};
