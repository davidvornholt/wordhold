import type { SpellingPitfall } from '@wordhold/ai/pitfalls/schema';
import type { CourseKind, LanguageCode } from '@wordhold/db/schema/courses';
import type { SoundControl } from '../../../shared/audio/use-pronunciation-audio';
import type { PreparedExampleSentence } from '../../../shared/examples/example-model';
import { ExampleSentence } from '../../../shared/ui/example-sentence';
import { SpellingPitfallNote } from '../../../shared/ui/spelling-pitfall-note';
import { Unfold } from '../../../shared/ui/unfold';
import { BookAnswer } from './answer-record';
import { type FeedbackPanelProps, JudgeNotes } from './feedback-panel';

export type FeedbackExampleProps = {
  readonly example: PreparedExampleSentence | null;
  readonly kind: CourseKind;
  // The example has been asked for and has not come yet.
  readonly preparing: boolean;
  readonly sentence: SoundControl | null;
  readonly targetLanguage: LanguageCode;
};

// The word in use, once it is ready, beside the key. It unfolds, so what is
// below it slides down rather than jumping when a sentence prepared late
// arrives.
export const FeedbackExample = ({
  example,
  kind,
  preparing,
  sentence,
  targetLanguage,
}: FeedbackExampleProps) => {
  if (example !== null) {
    return (
      <Unfold>
        <ExampleSentence
          example={example}
          sentence={sentence}
          targetLanguage={targetLanguage}
        />
      </Unfold>
    );
  }
  return kind === 'language' && preparing ? (
    <p className="text-muted-foreground">Beispielsatz wird vorbereitet …</p>
  ) : null;
};

export type WordNotesProps = Pick<
  FeedbackPanelProps,
  'answerLanguage' | 'busy' | 'id' | 'result' | 'submittedAnswer'
> & {
  // The word was missed and is being written out: what the last copy got
  // wrong, or null before one was checked.
  readonly missed: { readonly message: string | null } | null;
  // Where the word is most often misspelled, for a word written in the
  // course's language. Shown whatever the outcome, since a word spelled
  // right once can still be misspelled in a test.
  readonly spellingPitfalls: ReadonlyArray<SpellingPitfall> | null;
};

// What there is to say about a word beyond its verdict: what to do about a
// missed one, the book's word where the answer differs from it, what the
// judge found, and where the word is easy to misspell. It can be anything
// from nothing to a paragraph, so it stands with the key, beside it or
// under it, and never between the line and the key, which would move the
// key with every card. "Weiter" reads it out after the verdict.
export const WordNotes = ({
  answerLanguage,
  busy,
  id,
  missed,
  result,
  spellingPitfalls,
  submittedAnswer,
}: WordNotesProps) => (
  <div
    aria-busy={busy}
    aria-live="polite"
    className="flex flex-col gap-2 empty:hidden"
    id={id}
    role="status"
  >
    {missed === null ? null : (
      <p
        className={
          missed.message === null ? 'text-muted-foreground' : 'font-[650]'
        }
      >
        {missed.message ?? 'Einmal abschreiben, dann geht es weiter.'}
      </p>
    )}
    {missed === null ? (
      <BookAnswer
        answerLanguage={answerLanguage}
        kind="language"
        result={result}
        submittedAnswer={submittedAnswer}
      />
    ) : null}
    {result.graded ? <JudgeNotes result={result} /> : null}
    <SpellingPitfallNote
      language={answerLanguage}
      pitfalls={spellingPitfalls}
    />
  </div>
);

type CardAsideProps = {
  // What there is to say about a word, or null on the card of a definition
  // or a text, which says it under the verdict.
  readonly notes: WordNotesProps | null;
  // The word in use, or null for an answer that could not be judged.
  readonly example: FeedbackExampleProps | null;
};

// What stands with the key once a card is judged: beside it where there is
// room, with its first line of text at the height of the key's, and under
// it otherwise.
export const CardAside = ({ notes, example }: CardAsideProps) => (
  <div className="flex min-w-0 flex-col gap-4 empty:hidden lg:pt-3">
    {notes === null ? null : <WordNotes {...notes} />}
    {example === null ? null : <FeedbackExample {...example} />}
  </div>
);
