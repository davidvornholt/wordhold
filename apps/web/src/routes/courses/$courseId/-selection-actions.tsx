import { useNavigate } from '@tanstack/react-router';
import {
  type StudyAction,
  studyActionLabels,
} from '../../../features/courses/ui/study-action';
import { StudySelectionButton } from '../../../features/practice/ui/study-selection-button';
import { ActionLink } from '../../../shared/ui/action-link';
import type { StudyRouteSearch } from './-study-link';

type SelectionActionsProps = {
  readonly courseId: string;
  readonly action: StudyAction;
  // Where the words were picked: their book's or unit's page, or the list
  // with its filter and place.
  readonly search: Omit<
    StudyRouteSearch,
    'direction' | 'mode' | 'from' | 'selection' | 'exam'
  >;
  // False when the action covers the whole book or unit named in `search`,
  // which needs no saved selection.
  readonly picked: boolean;
  // Only a language course's words have example sentences to translate.
  readonly sentences: boolean;
  // The page has no key of its own, so the selection's leading action is
  // the one Enter presses.
  readonly screenKey?: boolean;
};

// Words already met can also be practised in their example sentences. Until
// one of them is met, a round would have nothing to translate.
export const SelectionActions = ({
  courseId,
  action,
  search,
  picked,
  sentences,
  screenKey = false,
}: SelectionActionsProps) => {
  const navigate = useNavigate();
  const { label, name } = studyActionLabels[action.intent];
  const enter = screenKey && action.primary;
  const variant = action.primary ? 'primary' : 'quiet';
  const translatable = sentences && action.intent === 'practice';
  if (!picked) {
    return (
      <>
        <ActionLink
          aria-label={name}
          enter={enter}
          params={{ courseId }}
          search={{ ...search, mode: action.intent }}
          to="/courses/$courseId/study"
          variant={variant}
        >
          {label}
        </ActionLink>
        {translatable ? (
          <ActionLink
            params={{ courseId }}
            search={search}
            to="/courses/$courseId/sentences"
            variant="quiet"
          >
            Sätze übersetzen
          </ActionLink>
        ) : null}
      </>
    );
  }
  return (
    <>
      <StudySelectionButton
        aria-label={name}
        courseId={courseId}
        enter={enter}
        entryIds={action.entryIds}
        open={(selection) =>
          navigate({
            params: { courseId },
            search: { ...search, mode: action.intent, selection },
            to: '/courses/$courseId/study',
          })
        }
        variant={variant}
      >
        {label}
      </StudySelectionButton>
      {translatable ? (
        <StudySelectionButton
          courseId={courseId}
          entryIds={action.entryIds}
          open={(selection) =>
            navigate({
              params: { courseId },
              search: { ...search, selection },
              to: '/courses/$courseId/sentences',
            })
          }
          variant="quiet"
        >
          Sätze übersetzen
        </StudySelectionButton>
      ) : null}
    </>
  );
};
