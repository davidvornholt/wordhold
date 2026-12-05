import { useMatchRoute } from '@tanstack/react-router';
import type { AnswerDirection } from '@wordhold/db/schema/directions';
import type { ReactNode } from 'react';
import {
  type CourseOutline,
  unitsByBook,
  type WordProgress,
} from '../../../features/courses/schemas/course-units';
import type { VocabularyFilter } from '../../../features/courses/schemas/vocabulary-search';
import { selectedEntryIds } from '../../../features/practice/schemas/session-request';
import type {
  PlaceSelectionData,
  VocabularySelectionData,
} from '../../../shared/session/vocabulary-selection';
import { ActionLink } from '../../../shared/ui/action-link';
import type { ActionVariant } from '../../../shared/ui/action-styles';
import { BackLink } from '../../../shared/ui/back-link';

// The words directly in one book, or one unit: what a learn, practice or
// study screen covers when it is opened from that book's or unit's page.
export type CoursePlace = WordProgress & {
  readonly selection: PlaceSelectionData;
  readonly name: string;
};

// Every place in course order: each book's own words, then its units.
export const coursePlaces = (
  outline: CourseOutline,
): ReadonlyArray<CoursePlace> =>
  unitsByBook(outline.books, outline.units).flatMap(({ book, units }) => [
    { ...book, selection: { bookId: book.id } },
    ...units.map((unit) => ({ ...unit, selection: { unitId: unit.id } })),
  ]);

export const findCoursePlace = (
  outline: CourseOutline,
  search: { readonly book?: string; readonly unit?: string },
): CoursePlace | undefined =>
  coursePlaces(outline).find(({ selection }) =>
    'bookId' in selection
      ? selection.bookId === search.book
      : selection.unitId === search.unit,
  );

// Words picked by hand, given as comma-separated entry IDs, narrow the book
// or unit named in the search to those words. The place still names where
// they were picked, so the screen leads back there.
export const courseSelection = (
  place: CoursePlace | undefined,
  entries: string | undefined,
): VocabularySelectionData | null => {
  const [first, ...rest] = selectedEntryIds(entries);
  if (first !== undefined) {
    return { entryIds: [first, ...rest] };
  }
  return place === undefined ? null : place.selection;
};

// The search parameters that narrow practice or study to a place. Without a
// place they cover the whole course, as a subject's list does.
export const placeSearch = (selection: PlaceSelectionData | null) => {
  if (selection === null) {
    return { book: undefined, unit: undefined };
  }
  return 'bookId' in selection
    ? { book: selection.bookId, unit: undefined }
    : { book: undefined, unit: selection.unitId };
};

type PlaceLinkProps = {
  readonly courseId: string;
  // Null for the whole course, whose page is the course page.
  readonly selection: PlaceSelectionData | null;
  readonly children: ReactNode;
};

type PlaceReturnLinkProps = PlaceLinkProps & {
  readonly filter: VocabularyFilter | undefined;
};

export const PlaceBackLink = ({
  courseId,
  filter,
  selection,
  children,
}: PlaceReturnLinkProps) => {
  if (selection === null) {
    return (
      <BackLink
        params={{ courseId }}
        search={{ filter }}
        to="/courses/$courseId"
      >
        {children}
      </BackLink>
    );
  }
  return 'bookId' in selection ? (
    <BackLink
      params={{ courseId, bookId: selection.bookId }}
      search={{ filter }}
      to="/courses/$courseId/books/$bookId"
    >
      {children}
    </BackLink>
  ) : (
    <BackLink
      params={{ courseId, unitId: selection.unitId }}
      search={{ filter }}
      to="/courses/$courseId/units/$unitId"
    >
      {children}
    </BackLink>
  );
};

export const PlacePageLink = ({
  courseId,
  filter,
  selection,
  variant,
  enter = false,
  children,
}: PlaceReturnLinkProps & {
  readonly variant: ActionVariant;
  // The screen's key, as on ActionLink.
  readonly enter?: boolean;
}) => {
  if (selection === null) {
    return (
      <ActionLink
        enter={enter}
        params={{ courseId }}
        search={{ filter }}
        to="/courses/$courseId"
        variant={variant}
      >
        {children}
      </ActionLink>
    );
  }
  return 'bookId' in selection ? (
    <ActionLink
      enter={enter}
      params={{ courseId, bookId: selection.bookId }}
      search={{ filter }}
      to="/courses/$courseId/books/$bookId"
      variant={variant}
    >
      {children}
    </ActionLink>
  ) : (
    <ActionLink
      enter={enter}
      params={{ courseId, unitId: selection.unitId }}
      search={{ filter }}
      to="/courses/$courseId/units/$unitId"
      variant={variant}
    >
      {children}
    </ActionLink>
  );
};

type PlaceLearnLinkProps = PlaceLinkProps & {
  readonly direction: AnswerDirection | undefined;
  readonly variant?: ActionVariant;
  // The screen's key, as on ActionLink.
  readonly enter?: boolean;
  readonly className?: string;
  readonly onClick?: () => void;
};

const placeLearnTarget = (
  courseId: string,
  selection: PlaceSelectionData | null,
) => {
  if (selection === null) {
    return { to: '/courses/$courseId/learn', params: { courseId } } as const;
  }
  return 'bookId' in selection
    ? ({
        to: '/courses/$courseId/books/$bookId/learn',
        params: { courseId, bookId: selection.bookId },
      } as const)
    : ({
        to: '/courses/$courseId/units/$unitId/learn',
        params: { courseId, unitId: selection.unitId },
      } as const);
};

// The learning pass loads before it shows, so the link says so while its
// own pass is loading, as the practice start buttons do.
export const PlaceLearnLink = ({
  courseId,
  selection,
  direction,
  variant,
  enter = false,
  className,
  onClick,
  children,
}: PlaceLearnLinkProps) => {
  const target = placeLearnTarget(courseId, selection);
  const matchRoute = useMatchRoute();
  const preparing =
    matchRoute({ ...target, search: { direction }, pending: true }) !== false;
  return (
    <ActionLink
      aria-busy={preparing}
      className={className}
      enter={enter}
      onClick={onClick}
      search={{ direction }}
      variant={variant}
      {...target}
    >
      {/* biome-ignore lint/suspicious/noLeakedRender: children is the link's own label, shown whenever it is not loading; nothing is rendered by accident. */}
      {preparing ? 'Wird vorbereitet …' : children}
    </ActionLink>
  );
};
