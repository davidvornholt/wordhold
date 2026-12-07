import { stretchTexture } from './rail-texture';

type FigureProps = {
  readonly label: string;
  readonly value: string;
  // The stretch of a rail drawn with the figures that this one counts. It
  // is shown before the label, as in the key of a chart, and not under the
  // number, which would then stand on a rule like a word.
  readonly mark?: 'solid' | 'broken';
};

// A number that matters on its screen, such as a count of a sitting, with
// its label under it. It is set in the type of a standing word but stands on
// no rule, which is kept for words. Set several in a <dl>.
export const Figure = ({ label, value, mark }: FigureProps) => (
  <div className="flex flex-col items-start">
    <dt className="order-2 mt-1.5 flex items-start gap-x-2 font-[650] text-[0.9375rem] leading-tight max-sm:text-sm">
      {mark === undefined ? null : (
        // Set at the middle of the label's first line.
        <span
          aria-hidden="true"
          data-figure-mark=""
          className={`mt-[0.45em] h-(--rule-shelf) w-4 shrink-0 forced-colors:hidden ${stretchTexture[mark]}`}
        />
      )}
      <span className="max-w-[8.5em]">{label}</span>
    </dt>
    <dd className="order-1 font-word text-[2.5rem] leading-none sm:text-[3.5rem]">
      {value}
    </dd>
  </div>
);
