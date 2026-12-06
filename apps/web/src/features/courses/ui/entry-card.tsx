import { type ReactNode, type SubmitEvent, useContext, useId } from 'react';
import type { CourseNouns } from '../../../shared/directions';
import { countNoun } from '../../../shared/format/count';
import { ActionBar } from '../../../shared/ui/action-bar';
import { Button } from '../../../shared/ui/button';
import { faultClass } from '../../../shared/ui/fault-styles';
import { sheetTitleClass } from '../../../shared/ui/sheet-styles';
import { VerdictMark } from '../../../shared/ui/verdict-mark';
import { EntryPlaceContext, useEntryDialog } from './entry-dialog-context';
import type { EntryCardState } from './use-entry-card';

type EntryCardProps = {
  readonly card: Pick<
    EntryCardState<unknown>,
    'busy' | 'failed' | 'filed' | 'held' | 'status' | 'submitRef'
  >;
  readonly nouns: CourseNouns;
  readonly submittable: boolean;
  readonly onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  readonly requestClose: () => void;
  // Names the live status for screen readers, such as "Status beim
  // Eintragen einer Vokabel".
  readonly statusLabel: string;
  // Whether Enter in the last field files the card, which "Eintragen" then
  // shows. A text takes Enter as a new line.
  readonly enterFiles: boolean;
  readonly children: ReactNode;
};

// What takes part in filing an entry (fileCard): the card shares its name
// with the newest row, which it sinks into, and the rows filed before
// keep theirs as they move down to make room. Rows further down may be
// scrolled out of the dialog, which a transition would not clip, so they
// simply move. A row that is n-th before the update is (n+1)-th after it.
const filingCardClass = 'filing-card:[view-transition-name:filing-entry]';
const filedRowClass =
  'filing-card:nth-[-n+5]:[view-transition-name:match-element] filing-row:not-first:nth-[-n+6]:[view-transition-name:match-element] filing-row:first:[view-transition-name:filing-entry]';

// There is one ink, so what needs attention is set heavy: a failure behind
// a solid mark, and an entry held back from closing without one.
const statusTone = (card: EntryCardProps['card']) => {
  if (card.failed) {
    return faultClass;
  }
  return card.held ? 'font-[650]' : 'text-muted-foreground';
};

// The card an entry is written on, which carries the dialog's title, and the
// entries filed from it below. The fields are mounted anew for each card, so
// whatever a field kept of the last entry, such as a proposal's hint, goes
// with it.
export const EntryCard = ({
  card,
  nouns,
  submittable,
  onSubmit,
  requestClose,
  statusLabel,
  enterFiles,
  children,
}: EntryCardProps) => {
  const { title, titleId } = useEntryDialog();
  const place = useContext(EntryPlaceContext);
  return (
    <div className="flex flex-col gap-8">
      <form
        className={`${filingCardClass} flex flex-col gap-6`}
        onSubmit={onSubmit}
      >
        <div className="flex flex-col gap-2">
          <h2 className={sheetTitleClass} id={titleId}>
            {title}
          </h2>
          {place}
        </div>
        <div
          className="flex animate-appear flex-col gap-5"
          key={card.filed.length}
        >
          {children}
        </div>
        <div className="flex flex-col gap-2">
          <ActionBar
            primary={
              <Button
                aria-keyshortcuts={enterFiles ? 'Enter' : undefined}
                disabled={!submittable}
                enter={enterFiles}
                ref={card.submitRef}
                type="submit"
              >
                Eintragen
              </Button>
            }
            secondary={
              <Button
                aria-keyshortcuts="Escape"
                disabled={card.busy}
                onClick={requestClose}
                variant="quiet"
              >
                {card.held ? 'Verwerfen' : 'Schließen'}
              </Button>
            }
          />
          <output
            aria-label={statusLabel}
            className={`min-h-6 ${statusTone(card)}`}
          >
            {card.status}
          </output>
        </div>
      </form>
      <FiledEntries entries={card.filed} nouns={nouns} />
    </div>
  );
};

// The entries filed while the dialog is open, newest first, so the one just
// filed lands right under the card it was written on: a section under its
// own rule, with a hairline between the rows.
const FiledEntries = ({
  entries,
  nouns,
}: {
  readonly entries: EntryCardState<unknown>['filed'];
  readonly nouns: CourseNouns;
}) => {
  const headingId = useId();
  if (entries.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={headingId} className="rule-top pt-3">
      <h3 className="eyebrow pb-1" id={headingId}>
        {countNoun(entries.length, nouns.singular, nouns.plural)} eingetragen
      </h3>
      <ul className="divide-y divide-border">
        {entries.map((entry) => (
          <li
            className={`${filedRowClass} grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 py-2.5 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)]`}
            key={entry.key}
          >
            <VerdictMark className="size-4 self-center" kind="check" />
            <span className="truncate font-word text-xl" lang={entry.frontLang}>
              {entry.front}
            </span>
            <span className="col-start-2 flex min-w-0 items-baseline gap-3 text-muted-foreground sm:col-start-3">
              <span className="truncate">{entry.back}</span>
              {entry.note === null ? null : (
                <span className="shrink-0 font-[650] text-foreground text-sm">
                  {entry.note}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
};
