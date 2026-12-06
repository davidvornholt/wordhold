type StackFigureProps = {
  readonly total: number;
  // How many pages are checked. They are drawn solid.
  readonly done: number;
  // The page on screen follows the checked ones and is drawn heavy; the
  // pages after it are then drawn light. Without one, every open page is
  // drawn alike.
  readonly current: boolean;
};

const sheetClass = (page: number, done: number, current: boolean): string => {
  if (page <= done) {
    return 'bg-foreground';
  }
  if (!current) {
    return 'border-2 border-foreground';
  }
  return page === done + 1
    ? 'border-[2.5px] border-foreground'
    : 'border border-border';
};

// A stack of pages drawn as small sheets: solid once checked, an outline
// while open. The words beside it say the same, so it is not read out.
export const StackFigure = ({ total, done, current }: StackFigureProps) => {
  const pages = Array.from({ length: total }, (_, index) => index + 1);
  return (
    <span aria-hidden="true" className="flex shrink-0 items-end gap-1">
      {pages.map((page) => (
        <span
          className={`h-4.5 w-3.5 ${sheetClass(page, done, current)}`}
          key={page}
        />
      ))}
    </span>
  );
};
