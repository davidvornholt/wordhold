import { sheetSizeClass, sheetStandClass } from './sheet-shelf-styles';

// A sheet that is still to do is tipped, each a little differently, on the
// corner it stands on. Once it is done it stands straight.
const tilts = [
  { origin: 'origin-bottom-left', tipped: '-rotate-3' },
  { origin: 'origin-bottom-right', tipped: 'rotate-2' },
  { origin: 'origin-bottom-left', tipped: '-rotate-1' },
  { origin: 'origin-bottom-right', tipped: 'rotate-3' },
  { origin: 'origin-bottom-left', tipped: '-rotate-2' },
  { origin: 'origin-bottom-right', tipped: 'rotate-1' },
] as const;

const tiltOf = (index: number) =>
  tilts[index % tilts.length] ?? { origin: '', tipped: '' };

type ShelfProps = {
  // The page is being stored or read: a gap runs along its shelf meanwhile.
  readonly reading?: boolean;
};

// The shelf under one sheet. It runs on to the end of the row, under the
// sheets that follow, so a row stands on one shelf however many it holds.
export const Shelf = ({ reading = false }: ShelfProps) => (
  <span
    aria-hidden="true"
    className="relative block h-(--rule-shelf) bg-foreground"
  >
    <span className="absolute inset-y-0 left-full w-screen bg-foreground" />
    {reading ? (
      <span className="absolute inset-0 overflow-hidden motion-reduce:hidden">
        <span className="block h-full w-1/4 animate-scan bg-background" />
      </span>
    ) : null}
  </span>
);

type StandingSheetProps = {
  readonly src: string;
  // Where the sheet is in its row, which decides how it is tipped.
  readonly index: number;
  // The sheet is done with, so it stands straight.
  readonly upright: boolean;
  // Something went wrong with the page: it carries the "!" mark.
  readonly marked: boolean;
};

// A photographed page as a white sheet printed in navy, in both modes. It
// comes down onto its shelf and stands up once it is done with.
export const StandingSheet = ({
  src,
  index,
  upright,
  marked,
}: StandingSheetProps) => {
  const tilt = tiltOf(index);
  return (
    <div className={`${sheetStandClass} capture-sheet-arrive`}>
      <div
        className={`relative ${sheetSizeClass} ${tilt.origin} transition-transform duration-(--motion-slow) ease-settle ${
          upright ? 'rotate-0' : tilt.tipped
        }`}
      >
        <img
          alt=""
          className="block aspect-3/4 w-full bg-paper object-cover object-top"
          src={src}
        />
        {marked ? (
          <span
            aria-hidden="true"
            className="absolute top-0 left-0 grid size-8 place-items-center bg-print font-extrabold text-lg text-paper leading-none"
          >
            !
          </span>
        ) : null}
      </div>
    </div>
  );
};
