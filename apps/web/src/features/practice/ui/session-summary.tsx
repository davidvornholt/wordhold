import type { ReactNode } from 'react';
import {
  earliestDate,
  formatLearningDate,
} from '../../../shared/dates/learning-date';
import { useOwnerTimeZone } from '../../../shared/dates/owner-time-zone';
import { countNoun } from '../../../shared/format/count';
import type { Stood } from '../../../shared/letters/rise';
import { itemsInNextSection } from '../../../shared/session/section-policy';
import { Button } from '../../../shared/ui/button';
import { Callout } from '../../../shared/ui/callout';
import { Figure } from '../../../shared/ui/figure';
import { ManagedHeading } from '../../../shared/ui/managed-heading';
import { roundHeadingClass } from '../../../shared/ui/round-styles';
import { StandingHeading } from '../../../shared/ui/standing-heading';
import type { PractisedWord } from '../services/practised-words';
import type { SessionQueue } from '../services/session-queue';
import { earliestScheduledReview } from '../services/session-queue';
import { RoundOutcome } from './round-outcome';
import { SummaryWords } from './summary-words';

// What a sitting says that had nothing to ask.
export type EmptySitting = {
  readonly title: string;
  // Why nothing was asked, where the title does not say it all.
  readonly text: string | null;
  // Nothing was asked because everything is done, so the title stands like
  // a word that holds.
  readonly done: boolean;
};

type SessionSummaryProps = {
  readonly queue: SessionQueue;
  readonly empty: EmptySitting;
  // The way back. Where nothing is left to continue with, it is the key of
  // the page, which the flag says.
  readonly renderBackControl: (key: boolean) => ReactNode;
  readonly continueControl?: ReactNode;
  readonly remainingReady: number;
  readonly initialNextDueAt?: Date | null;
  // The words of the sitting, and where they stood on the shelf of
  // practised words when the sitting ended.
  readonly words: ReadonlyArray<PractisedWord>;
  readonly risingFrom: ReadonlyMap<string, Stood>;
};

const NextDue = ({
  nextDueAt,
  now,
  timeZone,
  reviewIsDue,
}: {
  readonly nextDueAt: Date;
  readonly now: Date;
  readonly timeZone: string;
  readonly reviewIsDue: boolean;
}) => (
  <p className="text-lg">
    {reviewIsDue ? 'Reguläre Wiederholung · ' : 'Nächster Lerntermin '}
    <time className="font-bold" dateTime={nextDueAt.toISOString()}>
      {formatLearningDate(nextDueAt, timeZone, now)}
    </time>
  </p>
);

// How far the first pass came. The short form is for the eye; the full one
// names what is counted.
const FirstPass = ({ queue }: { readonly queue: SessionQueue }) => (
  <p className="text-muted-foreground">
    <span aria-hidden="true">
      Erster Durchgang · {queue.processedCardIds.length} von {queue.total}
    </span>
    <span className="sr-only">
      {`Erster Durchgang: ${queue.processedCardIds.length} von ${countNoun(
        queue.total,
        'Karte',
        'Karten',
      )}`}
    </span>
  </p>
);

const Outcome = ({ queue }: { readonly queue: SessionQueue }) => {
  const newlyKnown = queue.newlyKnownEntryIds.length;
  return (
    <RoundOutcome
      afterMistakes={queue.afterRoundCorrect}
      firstTry={queue.firstTryCorrect}
      // The cards that were asked. A sitting ended between two sections
      // leaves the rest of its cards unasked, and they say nothing about
      // how it went.
      total={queue.processedCardIds.length}
    >
      {newlyKnown === 0 ? null : (
        <Figure label="Neu sicher" value={`+${newlyKnown}`} />
      )}
    </RoundOutcome>
  );
};

// The heading of a sitting that asked nothing, with its reason.
const EmptyHeading = ({ empty }: { readonly empty: EmptySitting }) => (
  <div className="flex flex-col gap-3">
    {empty.done ? (
      <StandingHeading text={empty.title} />
    ) : (
      <ManagedHeading className={roundHeadingClass}>
        {empty.title}
      </ManagedHeading>
    )}
    {empty.text === null ? null : (
      <p className="max-w-[44em] text-lg text-muted-foreground">{empty.text}</p>
    )}
  </div>
);

export const SessionSummary = ({
  queue,
  empty,
  renderBackControl,
  continueControl,
  remainingReady,
  initialNextDueAt = null,
  words,
  risingFrom,
}: SessionSummaryProps) => {
  const ungraded = queue.ungradedCardIds.length;
  const nextDueAt = earliestDate([
    earliestScheduledReview(queue),
    initialNextDueAt,
  ]);
  const now = new Date();
  const timeZone = useOwnerTimeZone();
  const reviewIsDue = nextDueAt !== null && nextDueAt <= now;
  const showContinueControl =
    continueControl !== undefined && (remainingReady > 0 || reviewIsDue);

  return (
    <section className="flex flex-col gap-10 sm:gap-14">
      {queue.total === 0 ? (
        <EmptyHeading empty={empty} />
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-x-16 gap-y-7">
          <div className="flex flex-col gap-1.5">
            <ManagedHeading className={roundHeadingClass}>
              Für jetzt geschafft
            </ManagedHeading>
            <FirstPass queue={queue} />
          </div>
          <Outcome queue={queue} />
        </div>
      )}
      {words.length === 0 ? null : (
        <SummaryWords
          risingFrom={risingFrom}
          timeZone={timeZone}
          words={words}
        />
      )}
      <div className="flex flex-col gap-4">
        {ungraded === 0 ? null : (
          <Callout tone="warning">
            <p className="max-w-[44em]">
              {ungraded} {ungraded === 1 ? 'Karte konnte' : 'Karten konnten'}{' '}
              nicht bewertet werden. Lernstand und Termin blieben unverändert.
            </p>
          </Callout>
        )}
        {nextDueAt === null ? null : (
          <NextDue
            nextDueAt={nextDueAt}
            now={now}
            reviewIsDue={reviewIsDue}
            timeZone={timeZone}
          />
        )}
        {remainingReady > 0 ? (
          <p className="text-muted-foreground">
            Danach {remainingReady === 1 ? 'ist' : 'sind'} noch{' '}
            {countNoun(remainingReady, 'Karte', 'Karten')} offen. Die ältesten
            kommen zuerst.
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-7 gap-y-2 pt-1">
          {showContinueControl ? continueControl : null}
          {renderBackControl(!showContinueControl)}
        </div>
      </div>
    </section>
  );
};

type SectionCheckpointProps = {
  readonly queue: SessionQueue;
  readonly onContinue: () => void;
  readonly onFinish: () => void;
};

export const SectionCheckpoint = ({
  queue,
  onContinue,
  onFinish,
}: SectionCheckpointProps) => (
  <section className="flex animate-appear flex-col gap-5">
    <ManagedHeading className={roundHeadingClass}>
      Abschnitt {queue.section} abgeschlossen
    </ManagedHeading>
    <p className="text-lg text-muted-foreground">
      Noch {countNoun(queue.remaining.length, 'Karte', 'Karten')} in dieser
      Auswahl.
    </p>
    <div className="flex flex-wrap items-center gap-x-7 gap-y-2 pt-1">
      <Button enter={true} onClick={onContinue}>
        Weitere {itemsInNextSection(queue.remaining.length)} üben
      </Button>
      <Button onClick={onFinish} variant="quiet">
        Für jetzt beenden
      </Button>
    </div>
  </section>
);
