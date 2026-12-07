import type { LanguageCode } from '@wordhold/db/schema/courses';
import type { SoundControl } from '../../../shared/audio/use-pronunciation-audio';
import { normalizeAnswerForComparison } from '../../../shared/grading/normalize';
import { SoundButton } from '../../../shared/ui/sound-button';
import type { SentenceOutcome } from './use-sentence-check';

const sentenceHeading = (
  outcome: SentenceOutcome,
  repeated: boolean,
): string => {
  if (outcome.kind === 'skipped') {
    return 'Nicht gewusst';
  }
  if (!outcome.result.graded) {
    return outcome.result.message;
  }
  if (!outcome.result.correct) {
    return 'Noch nicht richtig';
  }
  return repeated ? 'Diesmal richtig' : 'Richtig';
};

const sameSentence = (left: string, right: string) =>
  normalizeAnswerForComparison(left) === normalizeAnswerForComparison(right);

const LabelledSentence = ({
  label,
  lang,
  sentence,
  sound,
}: {
  readonly label: string;
  readonly lang: LanguageCode;
  readonly sentence: string;
  readonly sound: SoundControl | null;
}) => (
  <div className="flex animate-appear flex-col gap-1 [animation-delay:var(--motion-base)]">
    <p className="eyebrow">{label}</p>
    <div className="flex items-start gap-x-4">
      <p
        className="wrap-break-word min-w-0 max-w-[30em] hyphens-auto font-display text-[1.375rem] leading-snug sm:text-[1.625rem]"
        lang={lang}
      >
        {sentence}
      </p>
      {sound === null ? null : (
        <SoundButton label="Satz anhören" sound={sound} />
      )}
    </div>
  </div>
);

// "Musterlösung" beside "Richtig" would read as a correction, so a correct
// answer that differs from the stored translation shows it as another way
// to say the same thing.
const referenceLabel = (outcome: SentenceOutcome): string =>
  outcome.kind === 'checked' && outcome.result.graded && outcome.result.correct
    ? 'Auch möglich'
    : 'Musterlösung';

type SentenceFeedbackProps = {
  // Links the "Weiter" action to this panel as its description.
  readonly id: string;
  readonly outcome: SentenceOutcome;
  readonly reference: string;
  readonly targetLanguage: LanguageCode;
  // The stored translation read aloud.
  readonly sentence: SoundControl | null;
  // The sentence was missed earlier in the round and is asked again.
  readonly repeated: boolean;
};

// What became of a sentence, under the learner's sentence: the verdict in
// the row the practice card's verdict stands in, the sentence with the
// fewest changes that fix it, why, and the stored translation to listen to.
export const SentenceFeedback = ({
  id,
  outcome,
  reference,
  targetLanguage,
  sentence,
  repeated,
}: SentenceFeedbackProps) => {
  const graded =
    outcome.kind === 'checked' && outcome.result.graded ? outcome.result : null;
  const correction = graded?.correction ?? null;
  const explanation = graded?.explanation ?? null;
  const repeatsReference =
    outcome.kind === 'checked' && sameSentence(outcome.answer, reference);
  return (
    <div
      aria-live="polite"
      className="mt-2 flex flex-col gap-4 sm:gap-5"
      id={id}
      role="status"
    >
      <p className="flex min-h-9 animate-appear flex-wrap items-center gap-x-5 text-[1.0625rem] sm:text-lg">
        <span className="font-bold">{sentenceHeading(outcome, repeated)}</span>
        {repeatsReference && sentence !== null ? (
          <SoundButton label="Satz anhören" sound={sentence} />
        ) : null}
      </p>
      {correction === null || sameSentence(correction, reference) ? null : (
        <LabelledSentence
          label="Korrigiert"
          lang={targetLanguage}
          sentence={correction}
          sound={null}
        />
      )}
      {explanation === null ? null : (
        <p className="max-w-[44em] text-muted-foreground">{explanation}</p>
      )}
      {repeatsReference ? null : (
        <LabelledSentence
          label={referenceLabel(outcome)}
          lang={targetLanguage}
          sentence={reference}
          sound={sentence}
        />
      )}
    </div>
  );
};
