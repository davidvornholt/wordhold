import type { ReactNode } from 'react';
import { WordFit } from '../letters/word-fit';

type WordLineProps = {
  // The texts the line has to be wide enough for.
  readonly fits: ReadonlyArray<string>;
  // The answer is being checked: a gap runs along the rule meanwhile.
  readonly pending?: boolean;
  // A control stands at the end of the line and takes room there.
  readonly padded?: boolean;
  // What is on the line: the field an answer is typed in, or what stands.
  readonly children: ReactNode;
  // What follows under the line in its grid, such as characters to add.
  readonly below?: ReactNode;
};

// Smaller than the word the card asks for, which stands above the line.
const lineSize =
  '[--word-max:2.5rem] [--word-min:1.75rem] sm:[--word-max:clamp(3rem,9.5svh,4.75rem)]';

// The line an answer is typed on and then stands on: standing letters on a
// thick rule. A long answer is set smaller so that it fits the line.
export const WordLine = ({
  fits,
  pending = false,
  padded = false,
  children,
  below,
}: WordLineProps) => (
  <div className="@container">
    <WordFit
      className={`grid ${lineSize} ${padded ? '[--word-pad:3.25rem]' : ''}`}
      fit="each"
      words={fits.map((text) => ({ text, hold: 'typed' }))}
    >
      <div className="word-line col-start-1 row-start-1">
        {/* Before what stands on it, so that the tail of a letter lies over the rule. */}
        <span
          aria-hidden="true"
          className="word-line-rule pointer-events-none overflow-hidden"
        >
          {pending ? (
            <span className="block h-full w-1/4 animate-scan bg-background motion-reduce:hidden" />
          ) : null}
        </span>
        {children}
      </div>
      {below}
    </WordFit>
  </div>
);
