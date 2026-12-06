import { dropFigureInTurn } from '../letters/entrance';
import { StandingWord } from '../letters/standing-word';

type FigureProps = {
  readonly label: string;
  readonly value: string;
  // The figure's place among the figures, which drop in one after another.
  readonly position: number;
};

// A number that matters on its screen, such as a count of a sitting: it
// stands on a shelf, its label under it. Set several in a <dl>.
export const Figure = ({ label, value, position }: FigureProps) => (
  <div className="flex flex-col items-start">
    <dt className="order-2 mt-2 max-w-[8.5em] font-[650] text-[0.9375rem] leading-tight max-sm:text-sm">
      {label}
    </dt>
    <dd className="shelf order-1 inline-flex min-w-[1.6em] items-end pe-[0.12em] text-[2.5rem] sm:text-[3.5rem]">
      <StandingWord
        entrance={dropFigureInTurn(position)}
        hold="held"
        text={value}
      />
    </dd>
  </div>
);
