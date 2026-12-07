import type { AnswerDirection } from '@wordhold/db/schema/directions';
import { useId } from 'react';
import {
  type CourseSubject,
  courseNouns,
  isListCourse,
} from '../../../shared/directions';
import { countNoun } from '../../../shared/format/count';
import { Checkbox } from '../../../shared/ui/selection-controls';
import type { VocabularyEntry } from '../schemas/course-units';
import { VocabularyEntryRow } from './vocabulary-entry-row';

const labelClasses = {
  // Course view: the unit name doubles as section heading and select-all.
  heading:
    'flex min-h-11 w-fit items-center gap-3 font-display text-[1.375rem] sm:text-2xl',
  // Unit view: a plain "Alle auswählen" control above the flat list.
  plain: 'flex min-h-11 w-fit items-center gap-3 text-muted-foreground',
} as const;

// A place's section opens with a rule, like every section of a page. A flat
// list is part of the section it is shown in, so it has none of its own.
const sectionClasses = {
  heading: 'rule-top flex flex-col pt-2',
  plain: 'flex flex-col',
} as const;

type VocabularyUnitSectionProps = {
  readonly label: string;
  readonly labelStyle: keyof typeof labelClasses;
  readonly entries: ReadonlyArray<VocabularyEntry>;
  readonly enabledDirections: ReadonlyArray<AnswerDirection>;
  readonly now: Date;
  readonly subject: CourseSubject;
  readonly selected: ReadonlyArray<string>;
  // How many entries the list shows before this section's first.
  readonly firstPosition: number;
  readonly showPitfalls: boolean;
  readonly onToggleEntry: (entryId: string) => void;
  readonly onOpenEntry: (entryId: string) => void;
  readonly onToggleAll: (
    entryIds: ReadonlyArray<string>,
    select: boolean,
  ) => void;
};

export const VocabularyUnitSection = ({
  label,
  labelStyle,
  entries,
  enabledDirections,
  now,
  subject,
  selected,
  firstPosition,
  showPitfalls,
  onToggleEntry,
  onOpenEntry,
  onToggleAll,
}: VocabularyUnitSectionProps) => {
  const selectAllId = useId();
  const selectedEntryCount = entries.filter((entry) =>
    selected.includes(entry.id),
  ).length;
  const allSelected =
    entries.length > 0 && selectedEntryCount === entries.length;
  const partiallySelected = selectedEntryCount > 0 && !allSelected;
  const nouns = courseNouns(subject);
  return (
    <section className={sectionClasses[labelStyle]}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6">
        <label className={labelClasses[labelStyle]} htmlFor={selectAllId}>
          <Checkbox
            aria-checked={partiallySelected ? 'mixed' : allSelected}
            checked={allSelected}
            disabled={entries.length === 0}
            id={selectAllId}
            indeterminate={partiallySelected}
            onChange={() =>
              onToggleAll(
                entries.map((entry) => entry.id),
                !allSelected,
              )
            }
          />
          {label}
        </label>
        {labelStyle === 'heading' ? (
          <p className="hidden text-muted-foreground sm:block">
            {countNoun(entries.length, nouns.singular, nouns.plural)}
          </p>
        ) : null}
      </div>
      <ul
        className={
          isListCourse(subject.kind) ? 'border-border border-t' : undefined
        }
      >
        {entries.map((entry, index) => (
          <VocabularyEntryRow
            enabledDirections={enabledDirections}
            entry={entry}
            key={entry.id}
            now={now}
            onOpen={() => onOpenEntry(entry.id)}
            onToggle={() => onToggleEntry(entry.id)}
            position={firstPosition + index}
            selected={selected.includes(entry.id)}
            showPitfalls={showPitfalls}
            subject={subject}
          />
        ))}
      </ul>
    </section>
  );
};
