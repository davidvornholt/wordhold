import type { ReactNode } from 'react';
import { ManagedHeading } from './managed-heading';
import { roundHeadingClass } from './round-styles';
import { StandingHeading } from './standing-heading';

type RoundNoticeProps = {
  // What there is to say in place of a round: "Keine Karten offen".
  readonly title: string;
  // The title says that everything is done, so it stands like a word that
  // holds. Any other title is text.
  readonly stands?: boolean;
  // Why there is nothing to ask, and what leads on.
  readonly children?: ReactNode;
  // The key that leads on, and any links beside it.
  readonly actions: ReactNode;
};

// The screen that stands where a round would be when there is nothing to
// ask, or nothing more: what is the case, why, and the key that leads on.
export const RoundNotice = ({
  title,
  stands = false,
  children,
  actions,
}: RoundNoticeProps) => (
  <section className="flex flex-col gap-7 sm:gap-9">
    <div className="flex flex-col gap-3">
      {stands ? (
        <StandingHeading text={title} />
      ) : (
        <ManagedHeading className={roundHeadingClass}>{title}</ManagedHeading>
      )}
      {children === undefined ? null : (
        <div className="flex max-w-[44em] flex-col gap-2 text-lg text-muted-foreground">
          {children}
        </div>
      )}
    </div>
    <div className="flex flex-wrap items-center gap-x-7 gap-y-2">{actions}</div>
  </section>
);
