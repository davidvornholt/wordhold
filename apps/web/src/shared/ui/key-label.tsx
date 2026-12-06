import type { ReactNode } from 'react';

type KeyLabelProps = {
  // What the key says.
  readonly children: ReactNode;
  // What the page says beside the key and still belongs to its name, such
  // as the direction it asks in.
  readonly beside: string;
};

// The label of a key that is kept short, so the key fits a phone. What
// stands beside the key is part of its name for assistive technology.
export const KeyLabel = ({ children, beside }: KeyLabelProps) => (
  <>
    {children}
    <span className="sr-only">{beside}</span>
  </>
);

// What stands beside such a key. It is part of the key's name already, so
// it is not read out a second time. On a phone it takes a line of its own
// under the key, so the page's other actions start below it.
export const BesideKey = ({ children }: { readonly children: string }) => (
  <p aria-hidden="true" className="text-muted-foreground max-sm:w-full">
    {children}
  </p>
);
