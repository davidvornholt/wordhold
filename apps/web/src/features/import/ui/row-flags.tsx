import { useId } from 'react';
import { Checkbox } from '../../../shared/ui/selection-controls';
import type { DraftDuplicate } from './draft-duplicates';
import { ledgerNoteSpan } from './ledger-grid';
import { RowNote } from './ledger-mark';

type DuplicateNoteProps = {
  readonly duplicate: Exclude<DraftDuplicate, { readonly verdict: 'none' }>;
  readonly confirmed: boolean;
  readonly disabled: boolean;
  readonly onConfirmedChange: (confirmed: boolean) => void;
};

const DuplicateNote = ({
  duplicate,
  confirmed,
  disabled,
  onConfirmedChange,
}: DuplicateNoteProps) => {
  const confirmationId = useId();
  return (
    <RowNote sign="=">
      <p>
        <span className="font-[650]">
          {duplicate.location === null
            ? 'Schon auf dieser Seite.'
            : `Schon in ${duplicate.location}.`}
        </span>
        {duplicate.verdict === 'exact'
          ? ' Wird nicht erneut importiert. Für eine Ausnahme ändere die Schreibweise oder den Beispielsatz.'
          : null}
      </p>
      {duplicate.verdict === 'exception' ? (
        <label
          className="flex min-h-8 items-center gap-2.5"
          htmlFor={confirmationId}
        >
          <Checkbox
            checked={confirmed}
            disabled={disabled}
            id={confirmationId}
            onChange={(event) => onConfirmedChange(event.target.checked)}
          />
          Als Ausnahme importieren (andere Schreibweise oder anderes Beispiel)
        </label>
      ) : null}
    </RowNote>
  );
};

type RowFlagsProps = {
  readonly uncertain: boolean;
  readonly duplicate: DraftDuplicate;
  readonly duplicateConfirmed: boolean;
  readonly disabled: boolean;
  readonly onDuplicateConfirmedChange: (confirmed: boolean) => void;
};

// What the reading could not settle on its own, written under the row it
// concerns.
export const RowFlags = ({
  uncertain,
  duplicate,
  duplicateConfirmed,
  disabled,
  onDuplicateConfirmedChange,
}: RowFlagsProps) => (
  <div className={`${ledgerNoteSpan} flex flex-col gap-2 pt-2.5 text-sm`}>
    {uncertain ? (
      <RowNote sign="!">
        <p>
          <span className="font-[650]">Unsicher gelesen.</span> Vergleiche den
          Eintrag mit dem Foto.
        </p>
      </RowNote>
    ) : null}
    {duplicate.verdict === 'none' ? null : (
      <DuplicateNote
        confirmed={duplicateConfirmed}
        disabled={disabled}
        duplicate={duplicate}
        onConfirmedChange={onDuplicateConfirmedChange}
      />
    )}
  </div>
);
