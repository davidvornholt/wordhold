import type { AnswerDirection } from '@wordhold/db/schema/directions';
import { type ReactNode, useId, useRef, useState } from 'react';
import {
  type CourseNouns,
  type CourseSubject,
  courseNouns,
} from '../../../shared/directions';
import { countNoun } from '../../../shared/format/count';
import { Button } from '../../../shared/ui/button';
import { LetterFloor } from '../../../shared/ui/letter-floor';
import {
  actionRowClass,
  pageSummaryClass,
  sectionHeadingClass,
} from '../../../shared/ui/page-styles';
import type { VocabularyEntry } from '../schemas/course-units';
import type { VocabularyFilter } from '../schemas/vocabulary-search';
import type { CourseEntryActions } from './entry-actions';
import { EntryDialog } from './entry-dialog';
import { SelectionNotice } from './selection-notice';
import type { StudyAction } from './study-action';
import { VocabularyLibrary } from './vocabulary-library';

type SubjectOverviewProps = {
  readonly subject: CourseSubject;
  // The subject's or collection's name, which its entries go to.
  readonly name: string;
  readonly entries: ReadonlyArray<VocabularyEntry>;
  readonly enabledDirections: ReadonlyArray<AnswerDirection>;
  // The filter shown on arrival, such as the difficult entries the overview
  // links to.
  readonly initialFilter: VocabularyFilter;
  readonly primaryAction: ReactNode | null;
  // The form for a term or text, saving into this subject or collection.
  readonly entryForm: ReactNode;
  // A subject's photographed notes are read as terms; a collection has none.
  readonly photoAction: ReactNode | null;
  // The subject's tests, which stand before its list, since the list can
  // run long: beside it on a wide screen, above it on a phone.
  readonly examSection: ReactNode;
  readonly renderStudyAction: (action: StudyAction) => ReactNode;
  readonly entryActions: CourseEntryActions;
};

const unintroducedOf = (entries: ReadonlyArray<VocabularyEntry>): number =>
  entries.filter((entry) => !entry.introduced).length;

const subjectSummary = (
  entries: ReadonlyArray<VocabularyEntry>,
  nouns: CourseNouns,
): string => {
  if (entries.length === 0) {
    return `Noch keine ${nouns.plural}`;
  }
  const unintroduced = unintroducedOf(entries);
  return [
    countNoun(entries.length, nouns.singular, nouns.plural),
    unintroduced === 0 ? null : `${unintroduced} noch kennenlernen`,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');
};

// A subject's page is its list of terms, a collection's its list of texts:
// the next thing to do and typing new entries, the floor, on which what is
// not learned yet lies, and under it the tests beside the list with its
// search and filters. Entries are typed in a dialog that stays open for the next
// one and adds each saved entry to the list behind it. An empty subject
// leads with typing, since its first entry is all there is to do.
export const SubjectOverview = ({
  subject,
  name,
  entries,
  enabledDirections,
  initialFilter,
  primaryAction,
  entryForm,
  photoAction,
  examSection,
  renderStudyAction,
  entryActions,
}: SubjectOverviewProps) => {
  const isEmpty = entries.length === 0;
  const nouns = courseNouns(subject);
  const [adding, setAdding] = useState(false);
  const [selectionNotice, setSelectionNotice] = useState('');
  const headingId = useId();
  // Takes focus once an entry is deleted, since its row is gone, and counts
  // the entries that are left.
  const summaryRef = useRef<HTMLParagraphElement>(null);
  let nextStep: ReactNode = primaryAction;
  if (primaryAction === null && !isEmpty) {
    nextStep = (
      <p className="min-h-11 content-center font-[650]">Für jetzt geschafft</p>
    );
  }
  return (
    <>
      <p
        className={`${pageSummaryClass} focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-3`}
        ref={summaryRef}
        tabIndex={-1}
      >
        {subjectSummary(entries, nouns)}
      </p>
      <div className={actionRowClass}>
        {nextStep}
        <Button
          aria-haspopup="dialog"
          enter={isEmpty}
          onClick={() => setAdding(true)}
          variant={isEmpty ? 'primary' : 'quiet'}
        >
          {nouns.singular} eintragen
        </Button>
        {photoAction}
      </div>
      <EntryDialog
        onClose={() => setAdding(false)}
        open={adding}
        place={name}
        title={`${nouns.plural} eintragen`}
      >
        {entryForm}
      </EntryDialog>
      <SelectionNotice notice={selectionNotice} />
      <LetterFloor
        language={subject.targetLanguage}
        loose={unintroducedOf(entries)}
        name={name}
      />
      {isEmpty ? (
        examSection
      ) : (
        <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <div>{examSection}</div>
          <section
            aria-labelledby={headingId}
            className="max-lg:rule-top flex flex-col gap-3 max-lg:pt-4 lg:pt-1.5"
          >
            <h2 className={sectionHeadingClass} id={headingId}>
              {nouns.plural}
            </h2>
            <VocabularyLibrary
              enabledDirections={enabledDirections}
              entries={entries}
              initialFilter={initialFilter}
              entryActions={entryActions}
              fallbackFocusRef={summaryRef}
              layout="flat"
              onSelectionNotice={setSelectionNotice}
              renderStudyAction={renderStudyAction}
              subject={subject}
            />
          </section>
        </div>
      )}
    </>
  );
};
