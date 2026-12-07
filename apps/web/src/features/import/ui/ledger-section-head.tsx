import { Button } from '../../../shared/ui/button';
import type { UnitSelectionData } from '../schemas/import-payload';
import type { Unit } from '../services/repository';
import { entryRange } from './entry-range';
import {
  ledgerGrid,
  ledgerHeadSpan,
  ledgerLeftColumn,
  ledgerRightColumn,
} from './ledger-grid';
import { UnitPicker } from './unit-picker';

type LedgerSectionHeadProps = {
  readonly rowId: string;
  readonly start: number;
  readonly end: number;
  readonly unit: UnitSelectionData;
  readonly units: ReadonlyArray<Unit>;
  readonly required: boolean;
  readonly disabled: boolean;
  readonly onChange: (unit: UnitSelectionData) => void;
  readonly onJoin: () => void;
};

// Where the page moves on to another unit, ruled off like a new heading in
// a notebook.
export const LedgerSectionHead = ({
  rowId,
  start,
  end,
  unit,
  units,
  required,
  disabled,
  onChange,
  onJoin,
}: LedgerSectionHeadProps) => (
  <div
    className={`${ledgerGrid} animate-appear pt-1 pb-5`}
    data-section-start={rowId}
  >
    <span
      aria-hidden="true"
      className="rule-top col-[1/-1] mb-4 sm:col-[1/4]"
    />
    <div className={`${ledgerLeftColumn} ${ledgerHeadSpan}`}>
      <UnitPicker
        disabled={disabled}
        label={`Einheit ab Eintrag ${start + 1}`}
        onChange={onChange}
        required={required}
        selection={unit}
        units={units}
      />
    </div>
    <div
      className={`${ledgerRightColumn} ${ledgerHeadSpan} flex flex-wrap items-end gap-x-5`}
    >
      <p className="hidden min-h-11 items-center text-muted-foreground sm:flex">
        {entryRange(start, end)}
      </p>
      <Button
        aria-label={`Einheitenwechsel ab Eintrag ${start + 1} aufheben`}
        disabled={disabled}
        onClick={onJoin}
        variant="quiet"
      >
        Aufheben
      </Button>
    </div>
  </div>
);
