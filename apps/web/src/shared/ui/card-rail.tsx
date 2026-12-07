import type { CSSProperties } from 'react';
import { stretchTexture } from './rail-texture';

type CardRailProps = {
  // The part of the round being asked, where naming it says something: a
  // later section, or the after-round. Null otherwise. On a phone it stands
  // over the bar, since one line of both would run into the way out.
  readonly label: string | null;
  // How many of the round's cards have been asked.
  readonly done: number;
  // How many of those were missed and come once more.
  readonly again?: number;
  readonly total: number;
  // The same in words, for assistive technology.
  readonly description: string;
};

const share = (cards: number): CSSProperties => ({ flexGrow: cards });

// What all three stretches of a rail share. A stretch of no cards takes no
// room, and one that changes grows or shrinks in place.
const stretch =
  'min-w-0 basis-0 transition-[flex-grow] duration-(--motion-base) ease-out';

type RailProps = {
  readonly solid: number;
  readonly broken: number;
  readonly faint: number;
  // How long the rail is.
  readonly className: string;
};

// A rule that shows the cards of a round by their share. Whoever draws it
// says the same in words, so it is not read out, and forced colors, which
// paint every background in the page's color and leave nothing of it, hide
// it.
export const Rail = ({ solid, broken, faint, className }: RailProps) => (
  <span
    aria-hidden="true"
    className={`flex h-(--rule-shelf) forced-colors:hidden ${className}`}
  >
    <span
      className={`${stretch} ${stretchTexture.solid}`}
      data-stretch="done"
      // biome-ignore lint/nursery/noInlineStyles: The share of the cards is data, not a design token.
      style={share(Math.max(0, solid))}
    />
    <span
      className={`${stretch} ${stretchTexture.broken}`}
      data-stretch="again"
      // biome-ignore lint/nursery/noInlineStyles: The share of the cards is data, not a design token.
      style={share(Math.max(0, broken))}
    />
    <span
      className={`${stretch} ${stretchTexture.faint}`}
      data-stretch="open"
      // biome-ignore lint/nursery/noInlineStyles: The share of the cards is data, not a design token.
      style={share(Math.max(0, faint))}
    />
  </span>
);

// Where the round is, in the corner of the page across from the way out: a
// rule that fills as the cards are asked. It is solid as far as the cards
// are done with, broken where a missed card comes once more, and faint
// where cards are still to come. The after-round closes the breaks. It is
// set against the page's content column, which has to be positioned and to
// start right under the page's top row.
export const CardRail = ({
  label,
  done,
  again = 0,
  total,
  description,
}: CardRailProps) => (
  <div className="absolute end-(--page-margin) bottom-full flex min-h-11 items-center gap-x-4 max-sm:flex-col max-sm:items-end max-sm:justify-center max-sm:gap-y-1.5 forced-colors:static forced-colors:items-start">
    {/* Forced colors paint every background in the page's color, which
        leaves nothing of the bar, so the words are shown in its place.
        They are longer than the bar and would run into the way out, so
        there they stand in a row of their own over the card. */}
    <p className="sr-only forced-colors:not-sr-only">
      {label === null ? description : `${label}: ${description}`}
    </p>
    {label === null ? null : (
      <p
        aria-hidden="true"
        className="whitespace-nowrap font-[650] max-sm:text-sm max-sm:leading-none forced-colors:hidden"
      >
        {label}
      </p>
    )}
    <Rail
      broken={Math.min(again, done)}
      className="w-24 sm:w-44"
      faint={total - done}
      solid={done - again}
    />
  </div>
);
