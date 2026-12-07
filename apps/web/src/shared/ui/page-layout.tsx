import type { ReactNode } from 'react';
import { StandingTitle } from './standing-title';

type PageLayoutProps = {
  readonly backControl: ReactNode;
  readonly title: string;
  // A small control for the page's subject as a whole, such as its
  // settings, set at the end of the title's line so it stays out of the
  // page's actions.
  readonly titleAction?: ReactNode;
  readonly children: ReactNode;
};

const titleSize =
  '[--word-max:2.5rem] sm:[--word-max:clamp(3rem,9.5svh,4.75rem)]';

// The shared page skeleton: the way back, then what the page is about
// standing on its shelf, and the content below in one vertical rhythm.
export const PageLayout = ({
  backControl,
  title,
  titleAction,
  children,
}: PageLayoutProps) => (
  <main className="page-column flex flex-col gap-5 pt-2 pb-12 sm:pt-3">
    {backControl}
    <div className="flex items-end gap-x-3">
      <div className="min-w-0 flex-1">
        <StandingTitle
          as="h1"
          standing="whole"
          text={title}
          textSize="text-[1.75rem] sm:text-[2.5rem]"
          wordSize={titleSize}
        />
      </div>
      {titleAction === undefined ? null : (
        <div className="shrink-0">{titleAction}</div>
      )}
    </div>
    {children}
  </main>
);
