import { maximumEntryTextLength } from '@wordhold/ai/extraction/schema';
import { useId } from 'react';
import { Button } from '../../../shared/ui/button';
import { ExampleErrors } from '../../../shared/ui/example-draft-editor';
import type { useExampleDraft } from '../../../shared/ui/use-example-draft';
import {
  relationKinds,
  relationLabels,
} from '../../../shared/vocabulary/related-words';
import type { DraftEntry } from './entry-row';
import {
  ledgerLineClass,
  ledgerSentenceClass,
  ledgerStruckClass,
} from './ledger-field-styles';
import { ledgerLeftColumn, ledgerRightColumn } from './ledger-grid';
import { ledgerField } from './ledger-keyboard';
import type { RelationLines } from './use-relation-lines';

type ColumnProps = {
  readonly entry: DraftEntry;
  readonly disabled: boolean;
  readonly example: ReturnType<typeof useExampleDraft<DraftEntry>>;
  // The row will not be imported, so its word and German are struck through.
  readonly struck: boolean;
  readonly onChange: (entry: DraftEntry) => void;
};

// A filled line no longer shows its placeholder, so each one keeps a visible
// name.
const RelationFields = ({
  entry,
  disabled,
  relations,
  onChange,
}: Pick<ColumnProps, 'entry' | 'disabled' | 'onChange'> & {
  readonly relations: RelationLines;
}) => {
  const fieldId = useId();
  return relationKinds.map((kind) => (
    <div className="flex items-baseline gap-3" key={kind}>
      <label
        className="w-22 shrink-0 text-muted-foreground text-sm"
        htmlFor={`${fieldId}-${kind}`}
      >
        {relationLabels[kind]}
      </label>
      <input
        {...ledgerField(kind)}
        className={ledgerSentenceClass}
        disabled={disabled}
        id={`${fieldId}-${kind}`}
        onChange={(event) => onChange({ ...entry, [kind]: event.target.value })}
        placeholder="mit Komma getrennt"
        ref={kind === 'synonyms' ? relations.focusOpened : undefined}
        value={entry[kind] ?? ''}
      />
    </div>
  ));
};

// The left page of the notebook: the word and its example sentence.
export const TermColumn = ({
  entry,
  disabled,
  example,
  struck,
  targetLabel,
  relations,
  onChange,
}: ColumnProps & {
  readonly targetLabel: string;
  readonly relations: RelationLines;
}) => (
  <div className={`${ledgerLeftColumn} row-start-1 flex flex-col`}>
    <input
      {...ledgerField('target')}
      aria-label={targetLabel}
      className={`${ledgerLineClass} font-[650] ${struck ? ledgerStruckClass : ''}`}
      disabled={disabled}
      maxLength={maximumEntryTextLength}
      onChange={(event) =>
        onChange({ ...entry, targetText: event.target.value })
      }
      placeholder={targetLabel}
      value={entry.targetText}
    />
    <textarea
      {...ledgerField('example')}
      {...example.sentenceField}
      aria-label="Beispielsatz"
      className={ledgerSentenceClass}
      placeholder="Beispielsatz (optional)"
      rows={1}
    />
    {relations.shown ? (
      <RelationFields
        disabled={disabled}
        entry={entry}
        onChange={onChange}
        relations={relations}
      />
    ) : null}
  </div>
);

// The right page: the German for the word and for its example sentence.
export const NativeColumn = ({
  entry,
  disabled,
  example,
  struck,
  onChange,
}: ColumnProps) => (
  <div
    className={`${ledgerRightColumn} row-start-2 mt-1.5 flex flex-col sm:row-start-1 sm:mt-0`}
  >
    <input
      {...ledgerField('native')}
      aria-label="Deutsch"
      className={`${ledgerLineClass} ${struck ? ledgerStruckClass : ''}`}
      disabled={disabled}
      maxLength={maximumEntryTextLength}
      onChange={(event) =>
        onChange({ ...entry, nativeText: event.target.value })
      }
      placeholder="Deutsch"
      value={entry.nativeText}
    />
    {example.sentence === '' ? (
      <Button
        className="-my-1.5 self-start"
        disabled={disabled || example.generating || !example.canGenerate}
        onClick={example.generateExample}
        variant="quiet-muted"
      >
        {example.generating ? 'Satz wird erzeugt …' : 'Beispielsatz erzeugen'}
      </Button>
    ) : (
      <textarea
        {...ledgerField('exampleNative')}
        {...example.translationField}
        aria-label="Deutsche Übersetzung des Beispielsatzes"
        className={ledgerSentenceClass}
        placeholder={
          example.translating
            ? 'Übersetzung wird erzeugt …'
            : 'Deutsche Übersetzung'
        }
        rows={1}
      />
    )}
    <ExampleErrors
      generationError={example.generationError}
      translationError={example.translationError}
    />
  </div>
);
