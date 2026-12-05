import type { AnswerDirection } from '@wordhold/db/schema/directions';
import { type ReactNode, useId, useRef, useState } from 'react';
import type { CourseSubject } from '../../../shared/directions';
import { Button } from '../../../shared/ui/button';
import type { VocabularyEntry } from '../schemas/course-units';
import type { VocabularyFilter } from '../schemas/vocabulary-search';
import type { CourseEntryActions } from './entry-actions';
import { EntryDialog } from './entry-dialog';
import { PlaceVocabularyEmpty } from './place-vocabulary-empty';
import { SelectionNotice } from './selection-notice';
import type { StudyAction } from './study-action';
import { VocabularyLibrary } from './vocabulary-library';

type PlaceVocabularyProps = {
  readonly place: 'book' | 'unit';
  // The book, or the book and unit, as the learner reads it.
  readonly placeName: string;
  readonly initialFilter: VocabularyFilter;
  readonly entries: ReadonlyArray<VocabularyEntry>;
  readonly enabledDirections: ReadonlyArray<AnswerDirection>;
  readonly subject: CourseSubject;
  readonly importAction: ReactNode;
  // The form for a word, saving into this book or unit.
  readonly entryForm: ReactNode;
  readonly renderStudyAction: (action: StudyAction) => ReactNode;
  readonly entryActions: CourseEntryActions;
};

// A unit's vocabulary, or the words directly in a book, with the one way to
// grow it by hand. The form opens in a dialog that stays open until the
// learner is done, so several words can be typed in a row and appear in the
// list behind it as they are saved. An empty book or unit offers typing next
// to photographing.
export const PlaceVocabulary = ({
  place,
  placeName,
  initialFilter,
  entries,
  enabledDirections,
  subject,
  importAction,
  entryForm,
  renderStudyAction,
  entryActions,
}: PlaceVocabularyProps) => {
  const [adding, setAdding] = useState(false);
  const [selectionNotice, setSelectionNotice] = useState('');
  // The first saved word replaces the empty state's button with this one.
  const addRef = useRef<HTMLButtonElement>(null);
  // Takes focus once an entry is deleted or a selection moved, since the row
  // or the selection is gone.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const isEmpty = entries.length === 0;
  let content: ReactNode = null;
  if (isEmpty) {
    content = (
      <PlaceVocabularyEmpty
        addAction={
          <Button
            aria-haspopup="dialog"
            onClick={() => setAdding(true)}
            variant="quiet"
          >
            Vokabel eintragen
          </Button>
        }
        importAction={importAction}
        place={place}
      />
    );
  } else {
    content = (
      <VocabularyLibrary
        enabledDirections={enabledDirections}
        entries={entries}
        entryActions={entryActions}
        fallbackFocusRef={headingRef}
        initialFilter={initialFilter}
        layout="flat"
        onSelectionNotice={setSelectionNotice}
        renderStudyAction={renderStudyAction}
        subject={subject}
      />
    );
  }
  return (
    <section
      aria-labelledby={headingId}
      className={`flex flex-col gap-4 ${isEmpty ? '' : 'rule-top pt-3'}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-6">
        <h2
          className="font-display text-[1.375rem] focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-3 sm:text-2xl"
          id={headingId}
          ref={headingRef}
          tabIndex={-1}
        >
          {isEmpty ? 'Vokabeln hinzufügen' : 'Vokabeln'}
        </h2>
        {isEmpty ? null : (
          <Button
            aria-haspopup="dialog"
            onClick={() => setAdding(true)}
            ref={addRef}
            variant="quiet"
          >
            Vokabel eintragen
          </Button>
        )}
      </div>
      <SelectionNotice notice={selectionNotice} />
      {content}
      <EntryDialog
        onClose={() => setAdding(false)}
        open={adding}
        place={placeName}
        returnFocusRef={addRef}
        title="Vokabeln eintragen"
      >
        {entryForm}
      </EntryDialog>
    </section>
  );
};
