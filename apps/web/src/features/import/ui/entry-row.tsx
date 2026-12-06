import { BetweenHorizontalStartIcon, XIcon } from 'lucide-react';
import type {
  ExampleDraft,
  ExampleGenerationSource,
  GeneratedExample,
} from '../../../shared/examples/example-draft';
import { Button } from '../../../shared/ui/button';
import { useExampleDraft } from '../../../shared/ui/use-example-draft';
import type { DraftDuplicate } from './draft-duplicates';
import { isUncertain } from './draft-rows';
import { NativeColumn, TermColumn } from './entry-row-columns';
import { ledgerGrid } from './ledger-grid';
import { RowNumber } from './ledger-mark';
import { rowActionClass, rowRevealClass } from './row-action-styles';
import { RowFlags } from './row-flags';
import { useRelationLines } from './use-relation-lines';

export type DraftEntry = ExampleDraft & {
  readonly confidence?: number;
  // Comma-separated, as typed or as read from the page.
  readonly synonyms?: string;
  readonly antonyms?: string;
};

type EntryRowProps = {
  readonly entry: DraftEntry;
  readonly rowId: string;
  readonly entryNumber: number;
  // Added by hand on this screen rather than read from the page.
  readonly added: boolean;
  readonly disabled: boolean;
  readonly targetLabel: string;
  readonly generateExample: (
    targetText: string,
    nativeText: string,
  ) => Promise<GeneratedExample>;
  readonly translateExample: (
    targetText: string,
  ) => Promise<{ readonly native: string }>;
  readonly duplicate: DraftDuplicate;
  readonly duplicateConfirmed: boolean;
  readonly onChange: (entry: DraftEntry) => void;
  readonly onTranslatedExample: (sentence: string, native: string) => void;
  readonly onGeneratedExample: (
    source: ExampleGenerationSource,
    generated: GeneratedExample,
  ) => void;
  readonly onDuplicateConfirmedChange: (confirmed: boolean) => void;
  readonly onRemove: () => void;
  // Null on a row that already starts a unit.
  readonly onStartUnit: (() => void) | null;
};

// One line of the ledger: the word and its example sentence in the left
// column, their German in the right, as a vocabulary notebook is kept. A row
// the reading was unsure about, or that is there already, carries its number
// in a solid block and says why underneath.
export const EntryRow = ({
  entry,
  rowId,
  entryNumber,
  added,
  disabled,
  targetLabel,
  generateExample,
  translateExample,
  duplicate,
  duplicateConfirmed,
  onChange,
  onGeneratedExample,
  onTranslatedExample,
  onDuplicateConfirmedChange,
  onRemove,
  onStartUnit,
}: EntryRowProps) => {
  const example = useExampleDraft({
    disabled,
    entry,
    generate: generateExample,
    translate: translateExample,
    onChange,
    onGenerated: onGeneratedExample,
    onTranslated: onTranslatedExample,
  });
  const relations = useRelationLines(entry);
  const uncertain = isUncertain(entry);
  const flagged = uncertain || duplicate.verdict !== 'none';
  // An exact duplicate is left out, and so is one in another spelling until
  // it is taken as an exception.
  const struck =
    duplicate.verdict === 'exact' ||
    (duplicate.verdict === 'exception' && !duplicateConfirmed);

  return (
    <li
      className={`${ledgerGrid} group pb-5 ${added ? 'animate-appear' : ''}`}
      data-row-id={rowId}
    >
      <div className="col-start-1 row-start-1 flex flex-col items-end gap-1 pe-1 sm:pe-2">
        <RowNumber flagged={flagged} noun="Eintrag" number={entryNumber} />
        {relations.shown ? null : (
          <button
            aria-label="+ Synonyme, Gegenteile"
            className={`${rowActionClass} ${rowRevealClass} size-6 font-[650] text-lg leading-none`}
            disabled={disabled}
            onClick={relations.open}
            title="Synonyme und Gegenteile eintragen"
            type="button"
          >
            +
          </button>
        )}
      </div>
      <TermColumn
        disabled={disabled}
        entry={entry}
        example={example}
        onChange={onChange}
        relations={relations}
        struck={struck}
        targetLabel={targetLabel}
      />
      <NativeColumn
        disabled={disabled}
        entry={entry}
        example={example}
        onChange={onChange}
        struck={struck}
      />
      <div className="col-start-3 row-span-2 row-start-1 flex flex-col items-end sm:col-start-4 sm:row-span-1">
        <Button
          aria-label={`Eintrag ${entryNumber} entfernen`}
          className="text-muted-foreground hover:text-foreground"
          data-row-remove={true}
          disabled={disabled}
          onClick={onRemove}
          title="Eintrag entfernen"
          variant="icon"
        >
          <XIcon aria-hidden={true} className="size-4" />
        </Button>
        {onStartUnit === null ? null : (
          <Button
            aria-label={`Andere Einheit ab Eintrag ${entryNumber}`}
            className={`text-muted-foreground hover:text-foreground ${rowRevealClass}`}
            data-row-split={true}
            disabled={disabled}
            onClick={onStartUnit}
            title="Andere Einheit ab hier"
            variant="icon"
          >
            <BetweenHorizontalStartIcon aria-hidden={true} className="size-4" />
          </Button>
        )}
      </div>
      {flagged ? (
        <RowFlags
          disabled={disabled}
          duplicate={duplicate}
          duplicateConfirmed={duplicateConfirmed}
          onDuplicateConfirmedChange={onDuplicateConfirmedChange}
          uncertain={uncertain}
        />
      ) : null}
    </li>
  );
};
