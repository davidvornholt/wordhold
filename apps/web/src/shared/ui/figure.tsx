type FigureProps = {
  readonly label: string;
  readonly value: string;
};

// A number that matters on its screen, such as a count of a sitting, with
// its label under it. It is set in the type of a standing word but stands on
// no rule, which is kept for words. Set several in a <dl>.
export const Figure = ({ label, value }: FigureProps) => (
  <div className="flex flex-col items-start">
    <dt className="order-2 mt-1.5 max-w-[8.5em] font-[650] text-[0.9375rem] leading-tight max-sm:text-sm">
      {label}
    </dt>
    <dd className="order-1 font-word text-[2.5rem] leading-none sm:text-[3.5rem]">
      {value}
    </dd>
  </div>
);
