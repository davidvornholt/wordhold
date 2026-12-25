import type { AnswerDirection } from '@wordhold/db/schema/directions';
import { type ReactNode, type RefObject, useRef, useState } from 'react';
import { type CourseSubject, courseNouns } from '../../../shared/directions';
import { countNoun } from '../../../shared/format/count';
import {
  ActionMenu,
  type ActionMenuItem,
} from '../../../shared/ui/action-menu';
import type { VocabularyEntry } from '../schemas/course-units';
import { DeleteSelectionDialog } from './delete-selection-dialog';
import type { CourseEntryActions } from './entry-actions';
import { MoveSelectionDialog } from './move-selection-dialog';
import { SkipLearningDialog } from './skip-learning-dialog';
import { type StudyIntent, studyIntents } from './study-action';
import { hasOpenLearning } from './vocabulary-schedule-status';
import { moveTargets } from './word-places';

type VocabularySelectionBarProps = {
  readonly entries: ReadonlyArray<VocabularyEntry>;
  readonly enabledDirections: ReadonlyArray<AnswerDirection>;
  readonly subject: CourseSubject;
  readonly actions: CourseEntryActions;
  // Learning what the selection still has open, or practising what it has
  // learned. The leading one is primary.
  readonly renderStudyAction: (
    intent: StudyIntent,
    primary: boolean,
  ) => ReactNode;
  // Where focus goes once the selection was moved or deleted, since the bar
  // is gone by then.
  readonly fallbackFocusRef: RefObject<HTMLElement | null>;
  // A move or deletion is being considered, or is done and the selection over.
  readonly onChangeStarted: () => void;
  readonly onChanged: (notice: string) => void;
};

// What stays at the bottom of the window while a selection exists, so the
// study actions are reachable however long the list grows. It lies under a
// floor of its own, on the page's ground from one edge of the window to the
// other, and covers the rows behind it.
export const VocabularySelectionBar = ({
  entries,
  enabledDirections,
  subject,
  actions,
  renderStudyAction,
  fallbackFocusRef,
  onChangeStarted,
  onChanged,
}: VocabularySelectionBarProps) => {
  const [skipping, setSkipping] = useState(false);
  const [change, setChange] = useState<'move' | 'delete' | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const nouns = courseNouns(subject);
  const canSkip = hasOpenLearning(entries, enabledDirections);
  const intents = studyIntents(entries, enabledDirections);
  const targets =
    actions.moving === null ? [] : moveTargets(actions.moving.places, entries);
  const startChange = (next: 'move' | 'delete') => {
    onChangeStarted();
    setChange(next);
  };
  const finishChange = (notice: string) => {
    setChange(null);
    onChanged(notice);
  };
  // The list empties the selection as the dialog closes on success, which takes
  // the menu with it.
  const changeFocusRef =
    entries.length === 0 ? fallbackFocusRef : menuTriggerRef;
  // A dialog the browser closed while it was saving counts as open until its
  // save and the page's reload settle (see Modal), and choosing it again
  // meanwhile would go nowhere. While a dialog is shown, the menu can't be
  // reached anyway.
  const settling = skipping || change !== null;
  const menuItems: ReadonlyArray<ActionMenuItem> = [
    ...(canSkip
      ? [
          {
            label: 'Kennenlernen überspringen',
            onSelect: () => setSkipping(true),
            opensDialog: true,
            disabled: settling,
          },
        ]
      : []),
    ...(targets.length === 0
      ? []
      : [
          {
            label: 'Auswahl verschieben',
            onSelect: () => startChange('move'),
            opensDialog: true,
            disabled: settling,
          },
        ]),
    {
      destructive: true,
      label: 'Auswahl löschen',
      onSelect: () => startChange('delete'),
      opensDialog: true,
      disabled: settling,
    },
  ];
  // Each action keeps its own slot, so it stays in place while the selection
  // changes whether the other one is offered.
  const studyAction = (intent: StudyIntent) =>
    intents.includes(intent)
      ? renderStudyAction(intent, intents[0] === intent)
      : null;
  return (
    <>
      {entries.length === 0 ? null : (
        <div className="ground-across before:floor sticky bottom-0 flex animate-appear flex-wrap items-center gap-x-4 gap-y-1 pt-3 pb-4 before:absolute before:inset-x-0 before:bottom-full sm:gap-x-7">
          <p className="font-[650] text-lg">
            {countNoun(entries.length, nouns.singular, nouns.plural)} ausgewählt
          </p>
          <div className="order-last flex basis-full flex-wrap items-center gap-x-7 gap-y-1 sm:order-none sm:basis-auto">
            {studyAction('learn')}
            {studyAction('practice')}
          </div>
          <div className="ms-auto">
            <ActionMenu
              items={menuItems}
              label="Weitere Aktionen"
              triggerRef={menuTriggerRef}
            />
          </div>
        </div>
      )}
      <SkipLearningDialog
        actions={actions}
        enabledDirections={enabledDirections}
        entries={entries}
        onClose={() => setSkipping(false)}
        open={skipping}
        returnFocusRef={menuTriggerRef}
        subject={subject}
      />
      {actions.moving === null ? null : (
        <MoveSelectionDialog
          entries={entries}
          move={actions.moving.move}
          onClose={() => setChange(null)}
          onMoved={finishChange}
          open={change === 'move'}
          options={targets}
          returnFocusRef={changeFocusRef}
          subject={subject}
        />
      )}
      <DeleteSelectionDialog
        entries={entries}
        onClose={() => setChange(null)}
        onDeleted={finishChange}
        open={change === 'delete'}
        remove={actions.remove}
        returnFocusRef={changeFocusRef}
        subject={subject}
      />
    </>
  );
};
