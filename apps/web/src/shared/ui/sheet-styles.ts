// What every dialog is drawn as: a sheet of the page's ground under a thick
// rule, with no box, shadow or dimming. The page behind is covered by its
// own ground, faintly see-through, so the sheet's text has nothing under it
// and the page stays where it was. A sheet that opens with nothing to focus
// holds the focus itself, which draws no frame around it: the sheet has
// just appeared, and the first Tab reaches its first control.
export const sheetClass =
  'border-foreground border-t-(length:--rule-shelf) bg-background backdrop:bg-background/90 focus-visible:outline-none';

// A sheet's title, in the type of a page's section.
export const sheetTitleClass =
  'wrap-break-word hyphens-auto font-display text-[1.625rem] sm:text-[2rem]';
