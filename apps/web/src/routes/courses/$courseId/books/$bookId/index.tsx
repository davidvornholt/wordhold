import {
  createFileRoute,
  Link,
  redirect,
  useRouter,
} from '@tanstack/react-router';
import { useState } from 'react';
import type {
  CourseOutline,
  CourseUnit,
} from '../../../../../features/courses/schemas/course-units';
import { parseSubjectSearch } from '../../../../../features/courses/schemas/vocabulary-search';
import {
  createCourseUnit,
  getCourseDirections,
  getCourseOutline,
  listCourseVocabulary,
  renameCourseBook,
  reorderCourseUnits,
} from '../../../../../features/courses/services/server-fns';
import { EditableBook } from '../../../../../features/courses/ui/book-editor';
import { bookSummary } from '../../../../../features/courses/ui/progress-status';
import { UnitSection } from '../../../../../features/courses/ui/unit-list';
import { getCourse } from '../../../../../features/import/server-fns';
import { isListCourse } from '../../../../../shared/directions';
import { ActionLink } from '../../../../../shared/ui/action-link';
import { BackLink } from '../../../../../shared/ui/back-link';
import { faultClass } from '../../../../../shared/ui/fault-styles';
import { LetterFloor } from '../../../../../shared/ui/letter-floor';
import { PageLayout } from '../../../../../shared/ui/page-layout';
import { rowLinkClass } from '../../../../../shared/ui/page-styles';
import {
  PlaceDirectionPlan,
  PlaceExtraLinks,
  PlaceWords,
} from '../../-place-screen';

type BookUnitsProps = {
  readonly courseId: string;
  readonly units: ReadonlyArray<CourseUnit>;
  // A book without words of its own offers the photo import here instead.
  readonly offerImport: boolean;
};

const BookUnits = ({ courseId, units, offerImport }: BookUnitsProps) => (
  <UnitSection
    importAction={
      offerImport ? (
        <ActionLink
          params={{ courseId }}
          to="/courses/$courseId/import"
          variant="quiet"
        >
          Seite fotografieren
        </ActionLink>
      ) : null
    }
    renderUnitLink={(unit) => (
      <Link
        className={rowLinkClass}
        params={{ courseId, unitId: unit.id }}
        to="/courses/$courseId/units/$unitId"
      >
        {unit.name}
      </Link>
    )}
    units={units}
  />
);

const unitsOf = (
  outline: CourseOutline,
  bookId: string,
): ReadonlyArray<CourseUnit> =>
  outline.units.filter((unit) => unit.bookId === bookId);

// One screen per book: the words that live directly in it, like a novel's,
// followed by its units, like a textbook's. A book with units but no words of
// its own shows only the units. Editing renames the book and arranges or adds
// its units.
const BookScreen = () => {
  const { filter } = Route.useSearch();
  const {
    book,
    books,
    course,
    courseEntries,
    directions,
    entries,
    outline,
    units,
  } = Route.useLoaderData();
  const router = useRouter();
  // The word list stays until the learner leaves, even once its last word was
  // moved or deleted, because focus and the notice of that change are in it.
  const [arrivedWithWords] = useState((book?.entries ?? 0) > 0);
  const backControl = (
    <BackLink params={{ courseId: course.id }} to="/courses/$courseId">
      {course.name}
    </BackLink>
  );

  if (book === undefined) {
    return (
      <PageLayout backControl={backControl} title={course.name}>
        <p className={faultClass}>
          Dieses Buch gehört nicht zu dieser Sprache.
        </p>
      </PageLayout>
    );
  }

  // Each edit refreshes the loader so the title and the page behind the
  // editor match what was saved.
  const bookUnits = async (
    update: Promise<CourseOutline>,
  ): Promise<ReadonlyArray<CourseUnit>> => {
    const updated = await update;
    await router.invalidate();
    return unitsOf(updated, book.id);
  };
  const place = { courseId: course.id, bookId: book.id };
  const wordPlace = { bookId: book.id, unitId: null };
  const showWords = book.entries > 0 || units.length === 0 || arrivedWithWords;
  // What is not learned yet anywhere in the book lies on its floor.
  const floor = (
    <LetterFloor
      language={course.targetLanguage}
      loose={[book, ...units].reduce(
        (total, part) => total + part.unintroduced,
        0,
      )}
      name={book.id}
    />
  );
  return (
    <PageLayout backControl={backControl} title={book.name}>
      <EditableBook
        book={book}
        books={books}
        createUnit={(name) =>
          bookUnits(createCourseUnit({ data: { ...place, name } }))
        }
        renameBook={async (name) => {
          await renameCourseBook({ data: { ...place, name } });
          await router.invalidate();
        }}
        reorderUnits={(expectedUnitIds, unitIds) =>
          bookUnits(
            reorderCourseUnits({
              data: { ...place, expectedUnitIds, unitIds },
            }),
          )
        }
        summary={bookSummary(book, units)}
        units={units}
      >
        {book.entries === 0 || book.directions.length === 0 ? (
          floor
        ) : (
          <PlaceDirectionPlan
            courseId={course.id}
            floor={floor}
            place={wordPlace}
            progress={book}
            subject={course}
          />
        )}
        <PlaceExtraLinks
          courseId={course.id}
          place={wordPlace}
          progress={book}
          subject={course}
        />
        {showWords ? (
          <PlaceWords
            course={course}
            courseEntries={courseEntries}
            enabledDirections={directions}
            entries={entries}
            initialFilter={filter ?? 'all'}
            outline={outline}
            place={wordPlace}
            placeName={book.name}
          />
        ) : null}
        {units.length === 0 ? null : (
          <BookUnits
            courseId={course.id}
            offerImport={!showWords}
            units={units}
          />
        )}
      </EditableBook>
    </PageLayout>
  );
};

export const Route = createFileRoute('/courses/$courseId/books/$bookId/')({
  validateSearch: parseSubjectSearch,
  // The book comes from the course's own list, which is what confirms it
  // belongs to this course before its entries are read.
  loader: async ({ params }) => {
    const [course, outline, directions, entries] = await Promise.all([
      getCourse({ data: params.courseId }),
      getCourseOutline({ data: params.courseId }),
      getCourseDirections({ data: params.courseId }),
      listCourseVocabulary({ data: params.courseId }),
    ]);
    // A subject or collection keeps its entries in one list on its own
    // page, so it has no book pages.
    if (isListCourse(course.kind)) {
      throw redirect({
        to: '/courses/$courseId',
        params: { courseId: course.id },
      });
    }
    return {
      book: outline.books.find((candidate) => candidate.id === params.bookId),
      books: outline.books,
      course,
      courseEntries: entries,
      directions,
      entries: entries.filter(
        (entry) => entry.bookId === params.bookId && entry.unitId === null,
      ),
      outline,
      units: outline.units.filter((unit) => unit.bookId === params.bookId),
    };
  },
  component: BookScreen,
});
