import { createFileRoute, redirect } from '@tanstack/react-router';
import { parseSubjectSearch } from '../../../../../features/courses/schemas/vocabulary-search';
import {
  getCourseDirections,
  getCourseOutline,
  listCourseVocabulary,
} from '../../../../../features/courses/services/server-fns';
import { progressSummary } from '../../../../../features/courses/ui/progress-status';
import { getCourse } from '../../../../../features/import/server-fns';
import { useOwnerTimeZone } from '../../../../../shared/dates/owner-time-zone';
import { isListCourse } from '../../../../../shared/directions';
import { BackLink } from '../../../../../shared/ui/back-link';
import { faultClass } from '../../../../../shared/ui/fault-styles';
import { LetterFloor } from '../../../../../shared/ui/letter-floor';
import { PageLayout } from '../../../../../shared/ui/page-layout';
import { pageSummaryClass } from '../../../../../shared/ui/page-styles';
import { wordLocation } from '../../../../../shared/vocabulary/book-name';
import {
  PlaceDirectionPlan,
  PlaceExtraLinks,
  PlaceWords,
} from '../../-place-screen';

// One screen per unit: progress, the unit's actions, and its vocabulary as a
// selectable list — no separate filtered Vokabelliste to jump to.
const UnitScreen = () => {
  const { filter } = Route.useSearch();
  const {
    book,
    course,
    courseEntries,
    directions,
    outline,
    unit,
    unitEntries,
  } = Route.useLoaderData();
  const timeZone = useOwnerTimeZone();
  const backControl =
    book === undefined ? (
      <BackLink params={{ courseId: course.id }} to="/courses/$courseId">
        {course.name}
      </BackLink>
    ) : (
      <BackLink
        params={{ courseId: course.id, bookId: book.id }}
        to="/courses/$courseId/books/$bookId"
      >
        {book.name}
      </BackLink>
    );

  if (unit === undefined) {
    return (
      <PageLayout backControl={backControl} title={course.name}>
        <p className={faultClass}>
          Diese Einheit gehört nicht zu dieser Sprache.
        </p>
      </PageLayout>
    );
  }

  const place = { bookId: unit.bookId, unitId: unit.id };
  // What is not learned yet in the unit lies on its floor.
  const floor = (
    <LetterFloor
      language={course.targetLanguage}
      loose={unit.unintroduced}
      name={unit.id}
    />
  );
  return (
    <PageLayout backControl={backControl} title={unit.name}>
      <p className={pageSummaryClass}>
        {book === undefined
          ? progressSummary(unit, timeZone)
          : `${book.name} · ${progressSummary(unit, timeZone)}`}
      </p>
      {unit.directions.length === 0 ? (
        floor
      ) : (
        <PlaceDirectionPlan
          courseId={course.id}
          floor={floor}
          place={place}
          progress={unit}
          subject={course}
        />
      )}
      <PlaceExtraLinks
        courseId={course.id}
        place={place}
        progress={unit}
        subject={course}
      />
      <PlaceWords
        course={course}
        courseEntries={courseEntries}
        enabledDirections={directions}
        entries={unitEntries}
        initialFilter={filter ?? 'all'}
        outline={outline}
        place={place}
        placeName={
          book === undefined ? unit.name : wordLocation(book.name, unit.name)
        }
      />
    </PageLayout>
  );
};

export const Route = createFileRoute('/courses/$courseId/units/$unitId/')({
  validateSearch: parseSubjectSearch,
  // The unit comes from the course's own list, which is what confirms it
  // belongs to this course before its entries are read.
  loader: async ({ params }) => {
    const [course, outline, directions, entries] = await Promise.all([
      getCourse({ data: params.courseId }),
      getCourseOutline({ data: params.courseId }),
      getCourseDirections({ data: params.courseId }),
      listCourseVocabulary({ data: params.courseId }),
    ]);
    // A subject or collection keeps its entries in one list on its own
    // page, so it has no unit pages.
    if (isListCourse(course.kind)) {
      throw redirect({
        to: '/courses/$courseId',
        params: { courseId: course.id },
      });
    }
    const unit = outline.units.find(
      (candidate) => candidate.id === params.unitId,
    );
    return {
      book: outline.books.find((candidate) => candidate.id === unit?.bookId),
      course,
      courseEntries: entries,
      directions,
      outline,
      unit,
      unitEntries: entries.filter((entry) => entry.unitId === params.unitId),
    };
  },
  component: UnitScreen,
});
