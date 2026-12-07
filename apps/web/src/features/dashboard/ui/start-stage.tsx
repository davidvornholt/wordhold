import type { ReactNode } from 'react';

type StartStageProps = {
  // Today's state, which the page opens with.
  readonly today: ReactNode;
  // The floor of the courses, which runs across the whole window.
  readonly floor: ReactNode;
  // What follows the courses: what is still open, and the fragile words.
  readonly children: ReactNode;
};

// The overview: today's state, then every course on one floor, then the
// rest. The courses come before the fragile words, because they are the way
// into everything else.
export const StartStage = ({ today, floor, children }: StartStageProps) => (
  <div className="flex flex-col">
    <div className="page-column">{today}</div>
    <div className="mt-7 sm:mt-8">{floor}</div>
    <div className="page-column flex flex-col">{children}</div>
  </div>
);
