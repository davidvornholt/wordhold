// The ledger's columns, shared by its rows, its headings and the unit
// changes between runs so every line writes into the same columns: entry
// number, the word with its example, the German, and the row's actions. On
// narrow screens the German moves under the word.
export const ledgerGrid =
  'grid grid-cols-[1.75rem_minmax(0,1fr)_2.75rem] sm:grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem]';

// A subject's notes have no examples, and a definition runs longer than its
// term: number, term, definition, and the remove button.
export const termLedgerGrid =
  'grid grid-cols-[1.75rem_minmax(0,1fr)_2.75rem] sm:grid-cols-[2rem_minmax(0,2fr)_minmax(0,3fr)_2.75rem]';

// The room between the two written columns, kept as padding so the rules of
// a row end where the rules of the row above it end.
export const ledgerLeftColumn = 'col-start-2 min-w-0 sm:pe-3';
export const ledgerRightColumn = 'col-start-2 min-w-0 sm:col-start-3 sm:ps-3';

// A note under a row runs under both written columns, and where they are
// stacked also under the row's actions.
export const ledgerNoteSpan = 'col-[2/-1] sm:col-[2/4]';

// A heading over a column has no action beside it, so where the columns are
// stacked it also takes the room the rows' actions stand in.
export const ledgerHeadSpan = 'col-end-[-1] sm:col-end-auto';

// What stands with the ledger without being one of its rows starts where
// the rows' fields start, so the row numbers hang in the margin as in a
// notebook.
export const ledgerInset = 'ms-7 sm:ms-8';

// The frame of a checklist over the ledger: its name over what is left to
// look at, and the row of jumps it offers, one per kind of flag.
export const checklistClass = `${ledgerInset} flex flex-col gap-1`;
export const flagJumpListClass = 'flex flex-wrap gap-x-8';
