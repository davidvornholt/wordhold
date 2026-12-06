import type { ReactNode } from 'react';

type FocusLayoutProps = {
  // The one way out, rendered through BackLink or its fixture stand-in.
  readonly exit: ReactNode;
  readonly title: string;
  readonly children: ReactNode;
};

// The shell for one task at a time: no top bar, only the way out and the
// page's title in one quiet row, which leaves its right end to where the
// round is (CardRail). Content starts at the top and the left edge, so
// the word never moves at the moment of judgment. The content column is as
// tall as the window, so a floor can lie at its foot.
export const FocusLayout = ({ exit, title, children }: FocusLayoutProps) => (
  <main className="flex min-h-svh flex-col overflow-x-clip">
    <header className="page-column pt-3 sm:pt-5">
      <div className="flex min-h-11 items-center gap-x-6 pe-32 sm:pe-64">
        {exit}
        <h1 className="sr-only min-w-0 sm:not-sr-only sm:truncate sm:text-muted-foreground">
          {title}
        </h1>
      </div>
    </header>
    <div className="page-column relative flex flex-1 flex-col pt-4 pb-5 sm:pt-7 sm:pb-6">
      {children}
    </div>
  </main>
);
