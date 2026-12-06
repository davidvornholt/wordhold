import type { LanguageCode } from '@wordhold/db/schema/courses';
import { type ReactNode, useState } from 'react';
import type { PrepareExamples } from '../../../shared/examples/example-model';
import { useExampleWarmup } from '../../../shared/examples/use-example-warmup';
import { countNoun } from '../../../shared/format/count';
import { germanLabels } from '../../../shared/languages';
import { CardRail } from '../../../shared/ui/card-rail';
import type { SentenceItem, SentenceSession } from '../schemas/sentence-models';
import {
  acceptSentence,
  emptySentenceRound,
  finishSentence,
  judgeSentence,
  nextSentence,
  type SentenceRound,
  sentenceRoundCounts,
} from '../services/sentence-round';
import { SentenceCard, type SentencePrompt } from './sentence-card';
import { SentenceSummary } from './sentence-summary';
import { type CheckSentence, railOutcomeOf } from './use-sentence-check';

const promptOf = (item: SentenceItem): SentencePrompt | null => {
  const { example } = item;
  if (example === null || example.nativeText === null) {
    return null;
  }
  return {
    entryId: item.entryId,
    word: item.nativeText,
    sentence: example.nativeText,
    reference: example.targetText,
    hasAudio: example.hasAudio,
  };
};

// The card while its sentence is still being prepared: the instruction
// stands already, and the note takes the place the sentence will take.
const PreparingSentence = ({
  targetLanguage,
}: {
  readonly targetLanguage: LanguageCode;
}) => (
  <div aria-busy="true" className="flex animate-appear flex-col">
    <p className="eyebrow">Übersetze auf {germanLabels[targetLanguage]}</p>
    <p
      className="mt-2 font-display text-[1.625rem] text-muted-foreground sm:text-[2.25rem]"
      role="status"
    >
      Satz wird vorbereitet …
    </p>
  </div>
);

type SentenceRunnerProps = {
  readonly session: SentenceSession;
  readonly targetLanguage: LanguageCode;
  readonly prepareExamples: PrepareExamples;
  readonly check: CheckSentence;
  // The way back from the summary, as the page's key where the flag says so.
  readonly renderBackControl: (key: boolean) => ReactNode;
  readonly continueControl: ReactNode;
};

const railDescription = (
  round: SentenceRound,
  roundSize: number,
  repeated: boolean,
): string => {
  if (repeated) {
    return `${countNoun(round.repeat.length, 'Satz', 'Sätze')} noch einmal`;
  }
  const processed = `${round.asked.length} von ${countNoun(
    roundSize,
    'Satz',
    'Sätzen',
  )} bearbeitet`;
  return round.repeat.length > 0
    ? `${processed} · ${round.repeat.length} für die Nachrunde`
    : processed;
};

const railProgress = (
  round: SentenceRound,
  roundSize: number,
  repeated: boolean,
): string =>
  repeated
    ? `${round.repeat.length} noch einmal`
    : `${round.asked.length} von ${roundSize}`;

const railDetail = (round: SentenceRound, repeated: boolean): string | null =>
  !repeated && round.repeat.length > 0
    ? `${round.repeat.length} für die Nachrunde`
    : null;

// The round's sentences are prepared one after the other while the learner
// translates, as in card practice. A word whose example could not be
// prepared, or has no German side, leaves the round once that is known.
export const SentenceRunner = ({
  session,
  targetLanguage,
  prepareExamples,
  check,
  renderBackControl,
  continueControl,
}: SentenceRunnerProps) => {
  const warmup = useExampleWarmup(session.items, prepareExamples);
  const [round, setRound] = useState(emptySentenceRound);
  const items = warmup.items.filter(
    (item) => !warmup.isSettled(item.entryId) || promptOf(item) !== null,
  );
  const entryIds = items.map((item) => item.entryId);
  const next = nextSentence(round, entryIds);
  const active =
    next === null
      ? undefined
      : items.find((item) => item.entryId === next.entryId);
  if (next === null || active === undefined) {
    return (
      <SentenceSummary
        continueControl={continueControl}
        counts={sentenceRoundCounts(round)}
        emptyReason={
          session.items.length === 0
            ? 'Die Sätze kommen aus den Beispielen der Wörter, die du hier schon gelernt hast. Lerne zuerst ein paar Wörter.'
            : 'Zu den gelernten Wörtern ließ sich gerade kein Beispielsatz vorbereiten. Versuche es später noch einmal.'
        }
        renderBackControl={renderBackControl}
      />
    );
  }
  const prompt = promptOf(active);
  // Two presses in quick succession would finish two cards, so each update
  // names the turn it was pressed on.
  const shown = { entryId: active.entryId, turn: round.turn };
  return (
    <>
      <CardRail
        description={railDescription(round, items.length, next.repeated)}
        detail={railDetail(round, next.repeated)}
        label={next.repeated ? 'Nachrunde' : null}
        progress={railProgress(round, items.length, next.repeated)}
      />
      {prompt === null ? (
        <PreparingSentence targetLanguage={targetLanguage} />
      ) : (
        <SentenceCard
          check={check}
          key={`${prompt.entryId}-${round.turn}`}
          onAccept={() => setRound((current) => acceptSentence(current, shown))}
          onNext={() => setRound((current) => finishSentence(current, shown))}
          onOutcome={(outcome) =>
            setRound((current) =>
              judgeSentence(current, railOutcomeOf(outcome)),
            )
          }
          prompt={prompt}
          repeated={next.repeated}
          targetLanguage={targetLanguage}
        />
      )}
    </>
  );
};
