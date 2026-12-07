import type { ReactNode } from 'react';
import { countNoun } from '../../../shared/format/count';
import { Callout } from '../../../shared/ui/callout';
import { Figure } from '../../../shared/ui/figure';
import { ManagedHeading } from '../../../shared/ui/managed-heading';
import { RoundNotice } from '../../../shared/ui/round-notice';
import { roundHeadingClass } from '../../../shared/ui/round-styles';
import type { SentenceRoundCounts } from '../services/sentence-round';

type SentenceSummaryProps = {
  readonly counts: SentenceRoundCounts;
  // Why nothing was asked, shown when no sentence was.
  readonly emptyReason: string;
  // The way back. Where no round can follow, it is the key of the page,
  // which the flag says.
  readonly renderBackControl: (key: boolean) => ReactNode;
  readonly continueControl: ReactNode;
};

// The end of a round of sentences, set like the end of a practice sitting:
// what the round was, its figures beside it, and the key to the next round.
export const SentenceSummary = ({
  counts,
  emptyReason,
  renderBackControl,
  continueControl,
}: SentenceSummaryProps) => {
  if (counts.firstPass.length === 0) {
    return (
      <RoundNotice
        actions={renderBackControl(true)}
        title="Noch keine Sätze zum Übersetzen"
      >
        <p>{emptyReason}</p>
      </RoundNotice>
    );
  }
  const { ungraded } = counts;
  return (
    <section className="flex flex-col gap-10 sm:gap-14">
      <div className="flex flex-wrap items-start justify-between gap-x-16 gap-y-7">
        <div className="flex flex-col gap-1.5">
          <ManagedHeading className={roundHeadingClass}>
            Runde beendet
          </ManagedHeading>
          <p className="text-muted-foreground">
            <span>Erster Durchgang · </span>
            <span>{countNoun(counts.firstPass.length, 'Satz', 'Sätze')}</span>
          </p>
        </div>
        <dl className="flex flex-wrap gap-x-11 gap-y-6">
          <Figure
            label="Auf Anhieb richtig"
            position={0}
            value={String(counts.firstTryCorrect)}
          />
          <Figure
            label="Nach Fehlern richtig"
            position={1}
            value={String(counts.afterRoundCorrect)}
          />
        </dl>
      </div>
      <div className="flex flex-col gap-4">
        {ungraded === 0 ? null : (
          <Callout tone="warning">
            <p className="max-w-[44em]">
              {ungraded === 1 ? 'Ein Satz konnte' : `${ungraded} Sätze konnten`}{' '}
              nicht geprüft werden.
            </p>
          </Callout>
        )}
        <div className="flex flex-wrap items-center gap-x-7 gap-y-2 pt-1">
          {continueControl}
          {renderBackControl(false)}
        </div>
      </div>
    </section>
  );
};
