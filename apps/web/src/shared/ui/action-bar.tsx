import type { ReactNode } from 'react';

type ActionBarProps = {
  // The one action that moves the card on. It keeps its place from
  // answering to continuing, so the hand does not move between the two.
  readonly primary: ReactNode;
  // A quieter way out of the card, such as "Weiß ich nicht", or nothing.
  readonly secondary: ReactNode;
};

// The row under a practice or learning card: the key first, where the eye
// ends after reading the card, and a link beside it.
export const ActionBar = ({ primary, secondary }: ActionBarProps) => (
  <div className="flex shrink-0 flex-wrap items-center gap-x-7 gap-y-2">
    {primary}
    {secondary}
  </div>
);
