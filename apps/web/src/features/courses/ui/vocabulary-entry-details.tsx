import type { AnswerDirection } from '@wordhold/db/schema/directions';
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  type CourseSubject,
  directionLabel,
  isListCourse,
} from '../../../shared/directions';
import { PROMPT_DROP } from '../../../shared/letters/entrance';
import { StandingWord } from '../../../shared/letters/standing-word';
import { Button } from '../../../shared/ui/button';
import { Dialog } from '../../../shared/ui/dialog';
import { SpellingPitfallNote } from '../../../shared/ui/spelling-pitfall-note';
import { statusNoteClass } from '../../../shared/ui/status-note-styles';
import type { VocabularyEntry } from '../schemas/course-units';
import type { CourseEntryActions } from './entry-actions';
import { EntryDeletion } from './entry-deletion';
import { EntryLearningAction } from './entry-learning-action';
import { showsPitfalls } from './vocabulary-filter-logic';
import { ScheduleItems } from './vocabulary-schedule';
import {
  entryStanding,
  type VocabularyCard,
} from './vocabulary-schedule-status';

type VocabularyEntryDetailsProps = {
  readonly entry: VocabularyEntry;
  readonly enabledDirections: ReadonlyArray<AnswerDirection>;
  readonly now: Date;
  readonly subject: CourseSubject;
  // The example sentence of a word, or the key points of a term. A text has
  // none.
  readonly detail: ReactNode;
  // Skipping a direction's learning pass, or going back to it.
  readonly renderCardAction: (card: VocabularyCard) => ReactNode;
};

const nativeLabels = {
  language: 'Übersetzung',
  terms: 'Definition',
  texts: 'Text',
} as const satisfies Record<CourseSubject['kind'], string>;

// What an entry's row leaves out: the whole translation, definition or
// text, each direction's schedule, where a word is often misspelled, and the
// example sentence or key points, which can be changed here. A definition or
// text keeps its line breaks.
const VocabularyEntryDetails = ({
  entry,
  enabledDirections,
  now,
  subject,
  detail,
  renderCardAction,
}: VocabularyEntryDetailsProps) => (
  <div className="flex flex-col gap-5">
    <dl className="flex flex-col">
      <div className="pb-5">
        <dt className="sr-only">{nativeLabels[subject.kind]}</dt>
        <dd
          className={
            isListCourse(subject.kind)
              ? 'max-w-[44em] hyphens-auto whitespace-pre-line'
              : 'hyphens-auto text-lg sm:text-xl'
          }
        >
          {entry.nativeText}
        </dd>
      </div>
      <ScheduleItems
        enabledDirections={enabledDirections}
        entry={entry}
        now={now}
        renderCardAction={renderCardAction}
        subject={subject}
      />
    </dl>
    {!isListCourse(subject.kind) && showsPitfalls(enabledDirections) ? (
      <SpellingPitfallNote
        language={subject.targetLanguage}
        pitfalls={entry.spellingPitfalls}
      />
    ) : null}
    {detail}
  </div>
);

type EntryView = 'details' | 'edit' | 'delete';

type EntryDialogBodyProps = Omit<
  VocabularyEntryDetailsProps,
  'detail' | 'renderCardAction'
> & {
  readonly actions: CourseEntryActions;
  readonly onBusyChange: (busy: boolean) => void;
  readonly onRemoved: () => void;
};

// The details, the form that corrects them, or the question whether to
// delete the entry. Leaving the form or the question returns focus to the
// button that led there.
const EntryDialogBody = ({
  entry,
  enabledDirections,
  now,
  subject,
  actions,
  onBusyChange,
  onRemoved,
}: EntryDialogBodyProps) => {
  const [view, setView] = useState<EntryView>('details');
  const [notice, setNotice] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const focusAfterRef = useRef<RefObject<HTMLButtonElement | null> | null>(
    null,
  );

  useEffect(() => {
    if (view === 'details' && focusAfterRef.current !== null) {
      focusAfterRef.current.current?.focus();
      focusAfterRef.current = null;
    }
  }, [view]);

  const showDetails = (focusAfter: RefObject<HTMLButtonElement | null>) => {
    focusAfterRef.current = focusAfter;
    setView('details');
  };

  const remove = async () => {
    setDeleting(true);
    setDeleteError(null);
    onBusyChange(true);
    try {
      await actions.remove([entry.id]);
      onBusyChange(false);
      onRemoved();
    } catch {
      setDeleteError(
        'Das Löschen hat nicht geklappt. Versuche es noch einmal.',
      );
      setDeleting(false);
      onBusyChange(false);
    }
  };

  const views: Record<EntryView, () => ReactNode> = {
    edit: () =>
      actions.renderEditor(entry, {
        onBusyChange,
        onSaved: (saved) => {
          setNotice(saved);
          showDetails(editRef);
        },
        onCancel: () => showDetails(editRef),
      }),
    delete: () => (
      <EntryDeletion
        deleting={deleting}
        error={deleteError}
        onConfirm={() => {
          remove().catch(() => undefined);
        }}
        onKeep={() => showDetails(deleteRef)}
      />
    ),
    details: () => (
      <div className="flex flex-col gap-6">
        <VocabularyEntryDetails
          detail={actions.renderDetail(entry)}
          enabledDirections={enabledDirections}
          entry={entry}
          now={now}
          renderCardAction={(card) => (
            <EntryLearningAction
              actions={actions}
              card={card}
              direction={
                isListCourse(subject.kind)
                  ? null
                  : directionLabel(card.direction, subject)
              }
              onBusyChange={onBusyChange}
              onChanged={setNotice}
            />
          )}
          subject={subject}
        />
        <div className="flex flex-wrap items-center gap-x-7 gap-y-2">
          <Button
            onClick={() => {
              setNotice('');
              setView('edit');
            }}
            ref={editRef}
          >
            Bearbeiten
          </Button>
          <Button
            onClick={() => {
              setNotice('');
              setDeleteError(null);
              setView('delete');
            }}
            ref={deleteRef}
            variant="quiet"
          >
            Löschen
          </Button>
        </div>
      </div>
    ),
  };

  // The notice stays mounted across the views, so a saved correction is
  // announced when the details return.
  return (
    <div className="flex flex-col">
      <output
        aria-label="Status beim Bearbeiten"
        className={`not-empty:mb-5 ${statusNoteClass}`}
      >
        {notice}
      </output>
      {views[view]()}
    </div>
  );
};

// A word stands in its details as it does in its list, only larger: on a
// shelf, as firmly as it is remembered. A phrase, a term or a title is text.
const TITLE_STANDS_UP_TO = 15;

const EntryTitle = ({
  entry,
  enabledDirections,
  now,
  subject,
}: Pick<
  VocabularyEntryDetailsProps,
  'entry' | 'enabledDirections' | 'now' | 'subject'
>) => {
  if (
    isListCourse(subject.kind) ||
    [...entry.targetText].length > TITLE_STANDS_UP_TO
  ) {
    return (
      <span
        lang={isListCourse(subject.kind) ? undefined : subject.targetLanguage}
      >
        {entry.targetText}
      </span>
    );
  }
  const standing = entryStanding(entry, enabledDirections, now);
  return (
    <span className="shelf inline-flex items-end ps-[0.03em] pe-[0.1em] pt-[0.3em] font-normal text-[2.75rem] tracking-normal sm:text-[3.5rem]">
      <StandingWord
        entrance={PROMPT_DROP}
        hold={standing.hold}
        hollow={standing.hollow}
        lang={subject.targetLanguage}
        text={entry.targetText}
      />
    </span>
  );
};

type VocabularyEntryDialogProps = {
  // Undefined while no entry's details are open.
  readonly entry: VocabularyEntry | undefined;
  readonly enabledDirections: ReadonlyArray<AnswerDirection>;
  readonly now: Date;
  readonly subject: CourseSubject;
  readonly actions: CourseEntryActions;
  // Where focus goes on closing when the entry's row is gone.
  readonly returnFocusRef: RefObject<HTMLElement | null> | undefined;
  readonly onClose: () => void;
  readonly onRemoved: (entryId: string) => void;
};

// One entry's details over its list, titled with the word or term, where
// the entry can also be corrected or deleted. The dialog stays open while a
// change is saved.
export const VocabularyEntryDialog = ({
  entry,
  enabledDirections,
  now,
  subject,
  actions,
  returnFocusRef,
  onClose,
  onRemoved,
}: VocabularyEntryDialogProps) => {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      closable={!busy}
      closeLabel="Schließen"
      onClose={onClose}
      open={entry !== undefined}
      returnFocusRef={returnFocusRef}
      title={
        entry === undefined ? null : (
          <EntryTitle
            enabledDirections={enabledDirections}
            entry={entry}
            now={now}
            subject={subject}
          />
        )
      }
    >
      {entry === undefined ? null : (
        <EntryDialogBody
          actions={actions}
          enabledDirections={enabledDirections}
          entry={entry}
          key={entry.id}
          now={now}
          onBusyChange={setBusy}
          onRemoved={() => onRemoved(entry.id)}
          subject={subject}
        />
      )}
    </Dialog>
  );
};
