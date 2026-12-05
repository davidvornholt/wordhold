import type { AnswerDirection } from '@wordhold/db/schema/directions';
import type { ReactNode } from 'react';
import type {
  CourseOutline,
  VocabularyEntry,
  WordProgress,
} from '../../../features/courses/schemas/course-units';
import type { VocabularyFilter } from '../../../features/courses/schemas/vocabulary-search';
import { DirectionPlan } from '../../../features/courses/ui/direction-plan';
import { PlaceExtras } from '../../../features/courses/ui/place-extras';
import { PlaceVocabulary } from '../../../features/courses/ui/place-vocabulary';
import type { WordPlace } from '../../../features/courses/ui/word-places';
import {
  type CourseSubject,
  courseNouns,
  directionLabel,
} from '../../../shared/directions';
import { countNoun } from '../../../shared/format/count';
import { germanLabels } from '../../../shared/languages';
import { readyCardsInNextSection } from '../../../shared/practice/session-policy';
import { itemsInNextSection } from '../../../shared/session/section-policy';
import type { PlaceSelectionData } from '../../../shared/session/vocabulary-selection';
import { ActionLink } from '../../../shared/ui/action-link';
import { KeyLabel } from '../../../shared/ui/key-label';
import { PlaceLearnLink, placeSearch } from './-course-place';
import {
  type EntryCourse,
  useCourseEntryActions,
  VocabularyEntryForm,
} from './-entry-forms';
import { SelectionActions } from './-selection-actions';

// The screens of a book and of a unit share their learning paths and their
// word list; only what they cover differs.

const placeSelection = ({ bookId, unitId }: WordPlace): PlaceSelectionData =>
  unitId === null ? { bookId } : { unitId };

type PlaceProgressProps = {
  readonly courseId: string;
  readonly place: WordPlace;
  readonly progress: WordProgress;
  readonly subject: CourseSubject;
};

type PlaceDirectionPlanProps = PlaceProgressProps & {
  // The page's floor, which lies between its key and the plan.
  readonly floor: ReactNode;
};

// The page's key is labelled without its direction, which stands beside
// it and stays part of its name.
export const PlaceDirectionPlan = ({
  courseId,
  place,
  progress,
  subject,
  floor,
}: PlaceDirectionPlanProps) => {
  const selection = placeSelection(place);
  const nouns = courseNouns(subject);
  return (
    <DirectionPlan
      floor={floor}
      progress={progress}
      renderLearnAction={(direction, variant) => {
        const label = `${countNoun(
          itemsInNextSection(direction.unintroduced),
          nouns.singular,
          nouns.plural,
        )} kennenlernen`;
        return (
          <PlaceLearnLink
            courseId={courseId}
            direction={direction.direction}
            enter={variant === 'primary'}
            selection={selection}
            variant={variant}
          >
            {variant === 'primary' ? (
              <KeyLabel
                beside={` · ${directionLabel(direction.direction, subject)}`}
              >
                {label}
              </KeyLabel>
            ) : (
              label
            )}
          </PlaceLearnLink>
        );
      }}
      renderScheduledAction={(direction, variant) => (
        <ActionLink
          enter={variant === 'primary'}
          params={{ courseId }}
          search={{ direction: direction.direction, ...placeSearch(selection) }}
          to="/courses/$courseId/practice"
          variant={variant}
        >
          <KeyLabel
            beside={` · ${directionLabel(direction.direction, subject)}`}
          >
            {`${countNoun(
              readyCardsInNextSection(direction.due, direction.firstReviews),
              'Karte',
              'Karten',
            )} üben`}
          </KeyLabel>
        </ActionLink>
      )}
      subject={subject}
    />
  );
};

// Sentence practice opens once any word here is introduced, in either
// direction. The lists of synonyms and antonyms are reviewed on a screen of
// their own, a book or unit at a time.
export const PlaceExtraLinks = ({
  courseId,
  place,
  progress,
  subject,
}: PlaceProgressProps) => {
  if (subject.kind !== 'language') {
    return null;
  }
  const search = placeSearch(placeSelection(place));
  return (
    <PlaceExtras
      languageLabel={germanLabels[subject.targetLanguage]}
      relationsAction={
        progress.entries === 0 ? null : (
          <ActionLink
            params={{ courseId }}
            search={search}
            to="/courses/$courseId/relations"
            variant="quiet"
          >
            Synonyme und Gegenteile bearbeiten
          </ActionLink>
        )
      }
      sentenceAction={
        progress.directions.some((direction) => direction.introduced > 0) ? (
          <ActionLink
            params={{ courseId }}
            search={search}
            to="/courses/$courseId/sentences"
            variant="quiet"
          >
            Sätze übersetzen
          </ActionLink>
        ) : null
      }
    />
  );
};

type PlaceWordsProps = {
  readonly initialFilter: VocabularyFilter;
  readonly course: EntryCourse;
  readonly place: WordPlace;
  readonly placeName: string;
  readonly enabledDirections: ReadonlyArray<AnswerDirection>;
  readonly entries: ReadonlyArray<VocabularyEntry>;
  readonly courseEntries: ReadonlyArray<VocabularyEntry>;
  readonly outline: CourseOutline;
};

export const PlaceWords = ({
  course,
  initialFilter,
  place,
  placeName,
  enabledDirections,
  entries,
  courseEntries,
  outline,
}: PlaceWordsProps) => {
  const courseId = course.id;
  const selection = placeSelection(place);
  const entryActions = useCourseEntryActions(course, courseEntries, outline);
  return (
    <PlaceVocabulary
      enabledDirections={enabledDirections}
      entries={entries}
      entryActions={entryActions}
      entryForm={
        <VocabularyEntryForm
          course={course}
          entries={courseEntries}
          place={place}
        />
      }
      importAction={
        <ActionLink
          enter={true}
          params={{ courseId }}
          to="/courses/$courseId/import"
        >
          Seite fotografieren
        </ActionLink>
      }
      initialFilter={initialFilter}
      place={place.unitId === null ? 'book' : 'unit'}
      placeName={placeName}
      renderStudyAction={(action) => (
        <SelectionActions
          action={action}
          courseId={courseId}
          search={{
            filter: action.list.filter,
            // The place stays the origin of a partial selection, so the
            // screen it opens leads back to its page.
            entries:
              action.entryIds.length === entries.length
                ? undefined
                : action.entryIds.join(','),
            ...placeSearch(selection),
          }}
          sentences={course.kind === 'language'}
        />
      )}
      subject={course}
    />
  );
};
