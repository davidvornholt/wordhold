import type { ReviewMode } from '@wordhold/db/schema/practice';
import { type ReactNode, useRef, useState } from 'react';
import { type CourseSubject, isListCourse } from '../../../shared/directions';
import {
  type PrepareExamples,
  withoutExamples,
} from '../../../shared/examples/example-model';
import { useExampleWarmup } from '../../../shared/examples/use-example-warmup';
import { countNoun } from '../../../shared/format/count';
import type { Stood } from '../../../shared/letters/rise';
import {
  type PreparePitfalls,
  withoutPitfalls,
} from '../../../shared/pitfalls/pitfall-model';
import { usePitfallWarmup } from '../../../shared/pitfalls/use-pitfall-warmup';
import { CardRail } from '../../../shared/ui/card-rail';
import { FallStage } from '../../../shared/ui/fall-stage';
import { shelfPlaces } from '../../../shared/ui/shelf-places';
import { WordShelf } from '../../../shared/ui/word-shelf';
import {
  type PracticeSession,
  remainingReadyCount,
  type SubmitResult,
} from '../schemas/practice-models';
import type { SubmitPayloadData } from '../schemas/submission-schema';
import {
  type PractisedWord,
  practisedHold,
  recordPractised,
} from '../services/practised-words';
import {
  advanceQueue,
  continueQueue,
  createSessionQueue,
  endSession,
  type SessionQueue,
} from '../services/session-queue';
import { CardPractice } from './card-practice';
import {
  type EmptySitting,
  SectionCheckpoint,
  SessionSummary,
} from './session-summary';

type SessionRunnerProps = {
  readonly session: PracticeSession;
  readonly subject: CourseSubject;
  readonly mode: ReviewMode;
  // What the summary says where the sitting had nothing to ask.
  readonly empty: EmptySitting;
  // The way back from the summary, as the page's key where the flag says so.
  readonly renderBackControl: (key: boolean) => ReactNode;
  readonly continueControl?: ReactNode;
  readonly prepareExamples: PrepareExamples;
  readonly preparePitfalls: PreparePitfalls;
  readonly submit: (input: {
    readonly data: SubmitPayloadData;
  }) => Promise<SubmitResult>;
};

const railDescription = (queue: SessionQueue): string => {
  if (queue.phase === 'after-round') {
    return `${countNoun(queue.pending.length, 'Karte', 'Karten')} noch einmal`;
  }
  const processed = `${queue.sectionProcessed} von ${countNoun(
    queue.sectionTotal,
    'Karte',
    'Karten',
  )} bearbeitet`;
  return queue.repeatCards.length > 0
    ? `${processed} · ${queue.repeatCards.length} für die Nachrunde`
    : processed;
};

const railProgress = (queue: SessionQueue): string =>
  queue.phase === 'after-round'
    ? `${queue.pending.length} noch einmal`
    : `${queue.sectionProcessed} von ${queue.sectionTotal}`;

const railDetail = (queue: SessionQueue): string | null =>
  queue.phase !== 'after-round' && queue.repeatCards.length > 0
    ? `${queue.repeatCards.length} für die Nachrunde`
    : null;

// The first section goes without a name; only a later one or the
// after-round says where the round is.
const railLabel = (queue: SessionQueue): string | null => {
  if (queue.phase === 'after-round') {
    return 'Nachrunde';
  }
  return queue.section > 1 ? `Abschnitt ${queue.section}` : null;
};

export const SessionRunner = ({
  session,
  subject,
  mode,
  empty,
  renderBackControl,
  continueControl,
  prepareExamples,
  preparePitfalls,
  submit,
}: SessionRunnerProps) => {
  const [queue, setQueue] = useState(() => createSessionQueue(session.items));
  const [practised, setPractised] = useState<ReadonlyArray<PractisedWord>>([]);
  // Where the practised words stood when the last card was left, so the
  // summary can let them rise from there.
  const [risingFrom, setRisingFrom] = useState<ReadonlyMap<string, Stood>>(
    () => new Map(),
  );
  const shelfRef = useRef<HTMLUListElement>(null);
  // A definition or text has no example sentence or spelling pitfalls.
  const listCourse = isListCourse(subject.kind);
  const warmup = useExampleWarmup(
    session.items,
    listCourse ? withoutExamples : prepareExamples,
  );
  const pitfallsOf = usePitfallWarmup(
    session.items,
    listCourse ? withoutPitfalls : preparePitfalls,
  );
  const head = queue.pending.at(0);
  const card =
    head === undefined
      ? undefined
      : {
          ...head,
          example:
            head.example ??
            warmup.items.find((item) => item.entryId === head.entryId)
              ?.example ??
            null,
          spellingPitfalls: pitfallsOf(head),
        };
  if (queue.phase !== 'checkpoint' && card === undefined) {
    return (
      <SessionSummary
        continueControl={continueControl}
        empty={empty}
        initialNextDueAt={session.available.nextDueAt}
        queue={queue}
        remainingReady={remainingReadyCount(session)}
        renderBackControl={renderBackControl}
        risingFrom={risingFrom}
        words={practised}
      />
    );
  }

  const now = new Date();
  return (
    <FallStage
      floor={
        <WordShelf
          label="Geübt"
          listRef={shelfRef}
          words={practised.map((word) => ({
            id: word.entryId,
            text: word.text,
            language: word.language,
            hold: practisedHold(word, now),
          }))}
        />
      }
    >
      <CardRail
        description={railDescription(queue)}
        detail={railDetail(queue)}
        label={railLabel(queue)}
        progress={railProgress(queue)}
      />
      {queue.phase === 'checkpoint' || card === undefined ? (
        <SectionCheckpoint
          onContinue={() => setQueue(continueQueue(queue))}
          onFinish={() => setQueue(endSession(queue))}
          queue={queue}
        />
      ) : (
        <CardPractice
          item={card}
          key={`${card.cardId}-${card.revision}`}
          mode={mode}
          onNext={(result) => {
            setRisingFrom(shelfPlaces(shelfRef.current));
            setPractised((words) =>
              recordPractised(words, {
                card,
                kind: subject.kind,
                language: subject.targetLanguage,
                result,
              }),
            );
            setQueue((current) => advanceQueue(current, card, result));
          }}
          prepareExamples={warmup.prepareExamples}
          repeated={queue.phase === 'after-round'}
          subject={subject}
          submit={submit}
        />
      )}
    </FallStage>
  );
};
