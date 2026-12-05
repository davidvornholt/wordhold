/*
 * The lines of the ledger. text-base (16px) is deliberate: smaller input
 * fonts make mobile Safari zoom into the field on focus.
 */
const written =
  'w-full bg-transparent text-base placeholder:text-muted-foreground focus-visible:outline-none disabled:text-muted-foreground';

// A word and its German: each is the rule it is written on, which is twice
// as thick while it is written on.
export const ledgerLineClass = `${written} min-h-10 border-input border-b-(length:--rule-thin) py-1.5 focus-visible:shadow-[0_var(--rule-thin)_0_0_var(--ring)]`;

// What hangs under a word, such as its example sentence: it wraps instead
// of scrolling out of its column, on a fine line that thickens the same way.
export const ledgerSentenceClass = `${written} field-sizing-content min-h-8 resize-none border-input border-b py-1 leading-6 focus-visible:shadow-[0_2px_0_0_var(--ring)]`;

// A row that will not be imported: its word is struck through.
export const ledgerStruckClass = 'text-muted-foreground line-through';
