type CardRailProps = {
  // The part of the round being asked, where naming it says something: a
  // later section, or the after-round. Null otherwise. On a phone it stands
  // over the progress, since one line of both would run into the way out.
  readonly label: string | null;
  // How far the round has come, short: "3 von 20".
  readonly progress: string;
  // What else is worth knowing, where there is room for it: "1 für die
  // Nachrunde".
  readonly detail?: string | null;
  // The same in words, for assistive technology.
  readonly description: string;
};

// Where the round is, in the corner of the page across from the way out.
// It is one short line: the word is what the screen is about. It is set
// against the page's content column, which has to be positioned and to
// start right under the page's top row.
export const CardRail = ({
  label,
  progress,
  detail = null,
  description,
}: CardRailProps) => (
  <div className="absolute end-(--page-margin) bottom-full flex min-h-11 items-center">
    <p className="sr-only">
      {label === null ? description : `${label}: ${description}`}
    </p>
    <p
      aria-hidden="true"
      className="flex items-baseline gap-x-1.5 whitespace-nowrap font-[650] tabular-nums max-sm:flex-col max-sm:items-end max-sm:leading-tight"
    >
      {label === null ? null : <span>{label}</span>}
      {label === null ? null : <span className="max-sm:hidden">·</span>}
      <span>{progress}</span>
      {detail === null ? null : (
        <span className="contents font-[450] text-muted-foreground max-sm:hidden">
          <span>·</span>
          <span>{detail}</span>
        </span>
      )}
    </p>
  </div>
);
