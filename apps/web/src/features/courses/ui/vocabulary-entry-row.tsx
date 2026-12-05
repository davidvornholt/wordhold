import type { AnswerDirection } from '@wordhold/db/schema/directions';
import { useId } from 'react';
import { useOwnerTimeZone } from '../../../shared/dates/owner-time-zone';
import { type CourseSubject, isListCourse } from '../../../shared/directions';
import { Checkbox } from '../../../shared/ui/selection-controls';
import { SpellingPitfallNote } from '../../../shared/ui/spelling-pitfall-note';
import type { VocabularyEntry } from '../schemas/course-units';
import { listItemNameClass } from './list-item-name-styles';
import { VocabularyEntryWord } from './vocabulary-entry-word';
import {
  answerSuffix,
  answerTally,
  entryStanding,
  scheduleSummary,
} from './vocabulary-schedule-status';

type VocabularyEntryRowProps = {
  readonly entry: VocabularyEntry;
  readonly enabledDirections: ReadonlyArray<AnswerDirection>;
  readonly now: Date;
  readonly subject: CourseSubject;
  readonly selected: boolean;
  // Where the entry is in the whole list, counted from zero.
  readonly position: number;
  // Lists a word's pitfall under it, to go through before a test.
  readonly showPitfalls: boolean;
  readonly onToggle: () => void;
  // Opens the entry's details over the list.
  readonly onOpen: () => void;
};

const openClass =
  'text-left focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-3';

// Text set on a row's line shares the baseline the word stands on, like
// writing on ruled paper. Its line box reaches below that baseline, which
// the margin takes back, so the line is drawn where the letters stand.
const onLineClass = '-mb-[0.37em]';
const onLineWideClass = 'lg:-mb-[0.37em]';

type RowSelectionProps = {
  readonly name: string;
  readonly selected: boolean;
  readonly onToggle: () => void;
  // Where the margin sits in its row, and the checkbox in the margin.
  readonly className: string;
  readonly boxClass?: string;
};

// The margin before a row, which selects it: the checkbox with room around
// it to press. Its label names it without being shown.
const RowSelection = ({
  name,
  selected,
  onToggle,
  className,
  boxClass,
}: RowSelectionProps) => {
  const id = useId();
  return (
    <label className={className} htmlFor={id}>
      <Checkbox
        checked={selected}
        className={boxClass}
        id={id}
        onChange={onToggle}
      />
      <span className="sr-only">{name} auswählen</span>
    </label>
  );
};

// A word is a picture of how well it is remembered: it stands on the row's
// line as firmly as it holds, with its translation written beside it on the
// same line and its status as a caption, under the line, or at the line's
// end where the window is wide. Ticking a row, or the margin before it, selects
// the word; the word itself opens its details.
const WordRow = ({
  entry,
  enabledDirections,
  now,
  subject,
  selected,
  position,
  showPitfalls,
  onToggle,
  onOpen,
}: VocabularyEntryRowProps) => {
  const timeZone = useOwnerTimeZone();
  return (
    <li className="items-baseline-last -mx-2 grid grid-cols-[auto_minmax(0,1fr)] px-2 pt-2 hover:bg-muted has-checked:bg-muted lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,20rem)]">
      <RowSelection
        boxClass="self-end"
        className="col-start-1 row-start-1 flex self-stretch pe-3"
        name={entry.targetText}
        onToggle={onToggle}
        selected={selected}
      />
      <div className="items-baseline-last col-start-2 row-start-1 flex gap-x-4">
        <span className="flex min-w-[50%] lg:min-w-[42%]">
          <button
            aria-haspopup="dialog"
            className={`inline-flex min-h-11 items-end ${openClass}`}
            onClick={onOpen}
            type="button"
          >
            <VocabularyEntryWord
              lang={subject.targetLanguage}
              position={position}
              standing={entryStanding(entry, enabledDirections, now)}
              text={entry.targetText}
            />
          </button>
        </span>
        <span
          className={`min-w-0 flex-1 hyphens-auto text-base sm:text-[1.0625rem] ${onLineClass}`}
        >
          {entry.nativeText}
        </span>
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none col-start-2 -col-end-1 row-start-1 self-end border-border border-b"
      />
      <p
        className={`col-start-2 row-start-2 pt-1.5 text-muted-foreground text-sm lg:col-start-3 lg:row-start-1 lg:ps-6 lg:pt-0 lg:text-right ${onLineWideClass}`}
      >
        {scheduleSummary(entry, enabledDirections, now, timeZone)}
        {answerSuffix(answerTally(entry, enabledDirections))}
      </p>
      {showPitfalls ? (
        <div className="col-start-2 -col-end-1 pt-3 pb-2 empty:hidden">
          <SpellingPitfallNote
            language={subject.targetLanguage}
            pitfalls={entry.spellingPitfalls}
          />
        </div>
      ) : null}
    </li>
  );
};

// A term or a title is not a word to be spelled, so it stays text: its name,
// which opens its details, the definition or the start of the text under
// it, and its status as a caption. A definition keeps its line breaks; a
// text can be long, so its row only starts it.
const ListEntryRow = ({
  entry,
  enabledDirections,
  now,
  subject,
  selected,
  onToggle,
  onOpen,
}: VocabularyEntryRowProps) => {
  const timeZone = useOwnerTimeZone();
  return (
    <li className="relative -mx-2 flex gap-3 px-2 py-4 after:absolute after:inset-x-2 after:bottom-0 after:border-border after:border-b hover:bg-muted has-checked:bg-muted">
      <RowSelection
        className="flex pt-1"
        name={entry.targetText}
        onToggle={onToggle}
        selected={selected}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <button
          aria-haspopup="dialog"
          className={listItemNameClass}
          onClick={onOpen}
          type="button"
        >
          {entry.targetText}
        </button>
        <p
          className={
            subject.kind === 'texts'
              ? 'line-clamp-2 max-w-[44em] hyphens-auto'
              : 'max-w-[44em] hyphens-auto whitespace-pre-line'
          }
        >
          {entry.nativeText}
        </p>
        <p className="text-muted-foreground text-sm">
          {scheduleSummary(entry, enabledDirections, now, timeZone)}
          {answerSuffix(answerTally(entry, enabledDirections))}
        </p>
      </div>
    </li>
  );
};

export const VocabularyEntryRow = (props: VocabularyEntryRowProps) =>
  isListCourse(props.subject.kind) ? (
    <ListEntryRow {...props} />
  ) : (
    <WordRow {...props} />
  );
