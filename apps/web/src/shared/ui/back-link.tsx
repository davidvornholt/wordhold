import { createLink } from '@tanstack/react-router';
import type { ComponentPropsWithRef } from 'react';

const backAnchorClass =
  'inline-flex min-h-11 w-fit items-center gap-2.5 font-[650] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ring';

// The one way back. Every screen's upper-left return control renders through
// this component so label prefix, size, and focus treatment never drift.
// Escape takes it from anywhere on the screen (see screen-keys.ts).
export const BackLink = createLink(
  ({ children, ...props }: Omit<ComponentPropsWithRef<'a'>, 'className'>) => (
    <a
      {...props}
      aria-keyshortcuts="Escape"
      className={backAnchorClass}
      data-back-link=""
    >
      <svg
        aria-hidden="true"
        className="shrink-0"
        fill="none"
        height="14"
        viewBox="0 0 18 14"
        width="18"
      >
        <path d="M17 7H3M8 2 3 7l5 5" stroke="currentColor" strokeWidth="2.4" />
      </svg>
      <span className="underline decoration-2 underline-offset-4">
        {children}
      </span>
    </a>
  ),
);
