// The sheets of a row stand side by side without a gap, so the shelf runs
// through under them. It is cut off where the page's column ends; the room
// at the start is for the corner of a tipped sheet.
export const shelfRowClass =
  '-ms-4 grid grid-cols-2 gap-y-8 overflow-x-clip ps-4 sm:grid-cols-[repeat(auto-fill,13rem)]';

// The room a sheet stands in: it is as wide as its column allows, and what
// is left beside it keeps a tipped sheet off its neighbour.
export const sheetStandClass = 'flex items-end pt-4 pe-6 sm:pe-8';

export const sheetSizeClass = 'w-full max-w-34 sm:w-44 sm:max-w-none';

// What is said about a sheet, under the shelf it stands on.
export const sheetCaptionClass =
  'flex animate-appear flex-col pe-4 pt-3 sm:text-[1.0625rem]';
