// The type and spacing a page's parts share, so a list on one screen reads
// like a list on the next.

// Running text: a size up from a phone's once there is room.
export const bodyTextClass = 'text-base sm:text-[1.0625rem]';

// The one line under a page's title that says what the page holds.
export const pageSummaryClass = `${bodyTextClass} text-muted-foreground`;

// The page's key and the links beside it.
export const actionRowClass = 'flex flex-wrap items-center gap-x-6 gap-y-1';

export const sectionHeadingClass = 'font-display text-[1.375rem] sm:text-2xl';

// What a section is for, under its heading. Text keeps a measure that can
// be read, however wide the page is.
export const sectionTextClass = `${bodyTextClass} max-w-[62ch] text-muted-foreground`;

// The name a row of a list goes by.
export const rowNameClass = 'font-[650] text-lg leading-snug';

// A list of rows between hairlines.
export const rowListClass = 'divide-y divide-border';

// A row whose name is its link: the whole row can be pressed, and says so
// under the pointer. The row names its link with `rowLinkClass`.
export const linkedRowClass =
  'relative isolate before:absolute before:-inset-x-3 before:inset-y-0 before:-z-10 hover:before:bg-muted';

export const rowLinkClass = `${rowNameClass} w-fit text-left decoration-2 underline-offset-4 after:absolute after:-inset-x-3 after:inset-y-0 hover:underline focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ring`;
