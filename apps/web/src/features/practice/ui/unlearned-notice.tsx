import type { ReactNode } from 'react';
import { countNoun } from '../../../shared/format/count';
import { Callout } from '../../../shared/ui/callout';

type UnlearnedNoticeProps = {
  // Cards of the selection neither learned nor skipped yet.
  readonly unlearned: number;
  // Leads to learning the selection.
  readonly learnAction: ReactNode;
};

// Practice asks only what has been learned or skipped, so a selection with
// cards still open says how many practice leaves out and offers learning
// them. It is an aside to the choice above it.
export const UnlearnedNotice = ({
  unlearned,
  learnAction,
}: UnlearnedNoticeProps) => (
  <Callout className="max-w-[44em] items-start" tone="neutral">
    <p>
      {`${countNoun(unlearned, 'Karte', 'Karten')} dieser Auswahl hast du noch nicht kennengelernt. Abgefragt wird nur, was du schon kennengelernt oder übersprungen hast.`}
    </p>
    {learnAction}
  </Callout>
);

// Free practice does not move the schedule the way a due review does, which
// is worth knowing before a sitting starts.
export const StudyScheduleNote = () => (
  <p className="max-w-[44em] text-muted-foreground">
    Richtige Antworten vor ihrem Termin verschieben den Lernplan nicht. Eine
    falsche Antwort wird dagegen früher erneut eingeplant.
  </p>
);
