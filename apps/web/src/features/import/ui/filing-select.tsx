import type { ComponentProps } from 'react';

// Where the page's words are filed, book and unit: the heading of the
// ledger, heavier and a size larger than the lines written under it.
const filingFieldClass =
  'min-h-11 w-full border-input border-b-(length:--rule-thin) bg-transparent py-1.5 font-[650] text-lg placeholder:font-normal placeholder:text-muted-foreground focus-visible:shadow-[0_var(--rule-thin)_0_0_var(--ring)] focus-visible:outline-none disabled:text-muted-foreground';

export const FilingSelect = (props: ComponentProps<'select'>) => (
  <div className="relative">
    <select
      {...props}
      className={`${filingFieldClass} appearance-none truncate pe-8`}
    />
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute end-1 top-1/2 -translate-y-1/2"
      fill="none"
      height="10"
      viewBox="0 0 16 10"
      width="16"
    >
      <path d="m2 2 6 6 6-6" stroke="currentColor" strokeWidth="2.4" />
    </svg>
  </div>
);

// The name of a book or unit this page starts.
export const FilingInput = (props: ComponentProps<'input'>) => (
  <input {...props} className={filingFieldClass} />
);
