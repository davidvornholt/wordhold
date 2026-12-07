import type { ReactNode } from 'react';

type LedgerMarkProps = {
  // One sign: "!" for a reading to check, "=" for what is there already,
  // "…" for a line that is not finished.
  readonly sign: string;
  readonly className?: string;
};

// There is one ink and no warning color, so a line that needs a look is
// marked by form: a solid block with a sign in it, as on a notice.
export const LedgerMark = ({ sign, className }: LedgerMarkProps) => (
  <span
    aria-hidden="true"
    className={`inline-grid size-5 shrink-0 place-items-center bg-foreground font-extrabold text-background text-sm leading-none ${className ?? ''}`}
  >
    {sign}
  </span>
);

type RowNumberProps = {
  // What the number counts, for assistive technology: "Eintrag", "Begriff".
  readonly noun: string;
  readonly number: number;
  // A row with a note under it carries its number in a solid block, so it
  // is found while the eye runs down the numbers.
  readonly flagged: boolean;
};

export const RowNumber = ({ noun, number, flagged }: RowNumberProps) => (
  <span
    className={`mt-2 inline-grid h-6 min-w-6 place-items-center px-0.5 text-sm tabular-nums leading-none ${
      flagged
        ? 'bg-foreground font-bold text-background'
        : 'text-muted-foreground'
    }`}
  >
    <span className="sr-only">{noun} </span>
    {number}
  </span>
);

type RowNoteProps = {
  readonly sign: string;
  readonly children: ReactNode;
};

// A note under the row it concerns, behind the sign its number stands for.
export const RowNote = ({ sign, children }: RowNoteProps) => (
  <div className="flex items-start gap-2.5">
    <LedgerMark sign={sign} />
    <div className="flex min-w-0 flex-col gap-1">{children}</div>
  </div>
);
