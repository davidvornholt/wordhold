import { ledgerLeftColumn, ledgerRightColumn } from './ledger-grid';

type LedgerColumnHeadsProps = {
  readonly grid: string;
  readonly left: string;
  readonly right: string;
};

// The names over a ledger's two written columns. Each field names its
// column for assistive technology, so the heading is visual only, and it
// goes where the columns are stacked.
export const LedgerColumnHeads = ({
  grid,
  left,
  right,
}: LedgerColumnHeadsProps) => (
  <div aria-hidden={true} className={`${grid} hidden pb-1 sm:grid`}>
    <span className={`eyebrow ${ledgerLeftColumn}`}>{left}</span>
    <span className={`eyebrow ${ledgerRightColumn}`}>{right}</span>
  </div>
);
