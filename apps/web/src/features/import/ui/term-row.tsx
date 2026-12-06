import { maximumEntryTextLength } from '@wordhold/ai/extraction/schema';
import { XIcon } from 'lucide-react';
import { useId } from 'react';
import { Button } from '../../../shared/ui/button';
import { isUncertain } from './draft-rows';
import { ledgerLineClass, ledgerStruckClass } from './ledger-field-styles';
import {
  ledgerLeftColumn,
  ledgerNoteSpan,
  ledgerRightColumn,
  termLedgerGrid,
} from './ledger-grid';
import { ledgerField } from './ledger-keyboard';
import { RowNote, RowNumber } from './ledger-mark';
import type { TermDraft, TermRepeat, TermRow } from './term-draft-rows';

const repeatNote = (
  repeat: Exclude<TermRepeat, { readonly verdict: 'none' }>,
) => {
  if (repeat.verdict === 'exact') {
    return (
      <>
        <span className="font-[650]">
          {repeat.onPage
            ? 'Schon weiter oben auf dieser Seite.'
            : 'Schon im Fach.'}
        </span>{' '}
        Wird nicht noch einmal eingetragen.
      </>
    );
  }
  return (
    <>
      <span className="font-[650]">
        {repeat.onPage
          ? `Weiter oben steht „${repeat.term}“.`
          : `Im Fach steht schon „${repeat.term}“.`}
      </span>{' '}
      Wegen der anderen Schreibweise wird der Begriff zusätzlich eingetragen.
    </>
  );
};

type TermRowFlagsProps = {
  readonly id: string;
  readonly uncertain: boolean;
  readonly repeat: TermRepeat;
};

// What the reading could not settle on its own, written under the row it
// concerns.
const TermRowFlags = ({ id, uncertain, repeat }: TermRowFlagsProps) => (
  <div
    className={`${ledgerNoteSpan} flex flex-col gap-2 pt-2.5 text-sm`}
    id={id}
  >
    {uncertain ? (
      <RowNote sign="!">
        <p>
          <span className="font-[650]">Unsicher gelesen.</span> Vergleiche den
          Begriff mit dem Foto.
        </p>
      </RowNote>
    ) : null}
    {repeat.verdict === 'none' ? null : (
      <RowNote sign="=">
        <p>{repeatNote(repeat)}</p>
      </RowNote>
    )}
  </div>
);

type TermRowProps = {
  readonly row: TermRow;
  readonly termNumber: number;
  // Added by hand on this screen rather than read from the photo.
  readonly added: boolean;
  readonly disabled: boolean;
  readonly repeat: TermRepeat;
  readonly incomplete: boolean;
  readonly onChange: (
    change: Partial<Pick<TermDraft, 'term' | 'definition'>>,
  ) => void;
  readonly onRemove: () => void;
};

// One line of the notes: the term on the left, its definition on the right,
// where it can wrap over several lines. A row the reading was unsure about,
// or that the subject already has, carries its number in a solid block and
// says why underneath.
export const TermLedgerRow = ({
  row,
  termNumber,
  added,
  disabled,
  repeat,
  incomplete,
  onChange,
  onRemove,
}: TermRowProps) => {
  const uncertain = isUncertain(row);
  const flagged = uncertain || repeat.verdict !== 'none';
  // A term the subject already has is left out.
  const struck = repeat.verdict === 'exact' ? ledgerStruckClass : '';
  const termMissing = incomplete && row.term.trim() === '';
  const definitionMissing = incomplete && row.definition.trim() === '';
  // The notes under the row describe its fields, so a screen reader names
  // them on entering the field rather than only in reading order.
  const flagsId = useId();
  const missingId = useId();
  const termNotes = [
    flagged ? flagsId : null,
    termMissing ? missingId : null,
  ].filter((id) => id !== null);

  return (
    <li
      className={`${termLedgerGrid} group pb-5 ${added ? 'animate-appear' : ''}`}
      data-row-id={row.rowId}
    >
      <div className="col-start-1 row-start-1 flex justify-end pe-1 sm:pe-2">
        <RowNumber
          flagged={flagged || incomplete}
          noun="Begriff"
          number={termNumber}
        />
      </div>
      <div className={`${ledgerLeftColumn} row-start-1`}>
        <input
          {...ledgerField('target')}
          aria-describedby={
            termNotes.length === 0 ? undefined : termNotes.join(' ')
          }
          aria-invalid={termMissing}
          aria-label="Begriff"
          className={`${ledgerLineClass} font-[650] ${struck}`}
          disabled={disabled}
          maxLength={maximumEntryTextLength}
          onChange={(event) => onChange({ term: event.target.value })}
          placeholder="Begriff"
          value={row.term}
        />
      </div>
      <div
        className={`${ledgerRightColumn} row-start-2 mt-1.5 sm:row-start-1 sm:mt-0`}
      >
        <textarea
          {...ledgerField('native')}
          aria-describedby={definitionMissing ? missingId : undefined}
          aria-invalid={definitionMissing}
          aria-label="Erklärung"
          className={`${ledgerLineClass} field-sizing-content block resize-none leading-6 ${struck}`}
          disabled={disabled}
          maxLength={maximumEntryTextLength}
          onChange={(event) => onChange({ definition: event.target.value })}
          placeholder="Erklärung"
          rows={1}
          value={row.definition}
        />
      </div>
      <div className="col-start-3 row-span-2 row-start-1 flex items-start justify-end sm:col-start-4 sm:row-span-1">
        <Button
          aria-label={`Begriff ${termNumber} entfernen`}
          className="text-muted-foreground hover:text-foreground"
          data-row-remove={true}
          disabled={disabled}
          onClick={onRemove}
          title="Begriff entfernen"
          variant="icon"
        >
          <XIcon aria-hidden={true} className="size-4" />
        </Button>
      </div>
      {flagged ? (
        <TermRowFlags id={flagsId} repeat={repeat} uncertain={uncertain} />
      ) : null}
      {/* Shown once the learner has left the row, not while they are still
          filling it in; a screen reader still reads it as the field's
          description. */}
      {incomplete ? (
        <div
          className={`${ledgerNoteSpan} pt-2.5 text-sm group-focus-within:hidden`}
          id={missingId}
        >
          <RowNote sign="…">
            <p>
              {termMissing
                ? 'Der Begriff fehlt. Ergänze ihn oder entferne die Zeile.'
                : 'Die Erklärung fehlt. Ergänze sie oder entferne die Zeile.'}
            </p>
          </RowNote>
        </div>
      ) : null}
    </li>
  );
};
