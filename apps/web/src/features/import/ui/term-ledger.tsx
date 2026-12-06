import { maximumEntriesPerPage } from '@wordhold/ai/extraction/schema';
import { Button } from '../../../shared/ui/button';
import { LedgerColumnHeads } from './ledger-column-heads';
import { ledgerInset, termLedgerGrid } from './ledger-grid';
import { termRemovalNotice } from './removal-notice';
import { RemovedRow } from './removed-row';
import { termRowWasAdded } from './term-draft-rows';
import { TermLedgerRow } from './term-row';
import type { TermReviewForm } from './use-term-review';

type TermLedgerProps = {
  readonly form: TermReviewForm;
  readonly busy: boolean;
};

// The page's terms as the notes keep them: one ruled line per term, its
// definition in the right-hand column.
export const TermLedger = ({ form, busy }: TermLedgerProps) => {
  const { rows, removal, review } = form;
  const removedRow =
    removal === null ? null : (
      <RemovedRow
        disabled={busy}
        grid={termLedgerGrid}
        key="removed"
        notice={termRemovalNotice(removal)}
        onUndo={form.undoRemoval}
      />
    );

  return (
    <div className="flex flex-col">
      <LedgerColumnHeads
        grid={termLedgerGrid}
        left="Begriff"
        right="Erklärung"
      />
      {rows.length === 0 ? (
        <p className={`${ledgerInset} pb-3 text-muted-foreground`}>
          Diese Seite hat noch keine Begriffe. Füge sie selbst hinzu.
        </p>
      ) : null}
      {rows.length === 0 && removal === null ? null : (
        <ul aria-label="Begriffe">
          {rows.flatMap((row, index) => {
            const termRow = (
              <TermLedgerRow
                added={termRowWasAdded(row)}
                disabled={busy}
                incomplete={review.incomplete.includes(index)}
                key={row.rowId}
                onChange={(change) => form.changeRow(index, change)}
                onRemove={() => form.removeRow(index)}
                repeat={review.repeats[index] ?? { verdict: 'none' }}
                row={row}
                termNumber={index + 1}
              />
            );
            return removal?.index === index ? [removedRow, termRow] : [termRow];
          })}
          {removal?.index === rows.length ? removedRow : null}
        </ul>
      )}
      <Button
        className={`${ledgerInset} self-start`}
        data-ledger-add={true}
        disabled={busy || rows.length >= maximumEntriesPerPage}
        onClick={form.appendRow}
        variant="quiet"
      >
        Begriff hinzufügen
      </Button>
    </div>
  );
};
