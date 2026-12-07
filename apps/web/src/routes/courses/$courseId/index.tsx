import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { SettingsIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { BibleSummary } from '../../../features/bibles/schemas/bible-models';
import { listBibles } from '../../../features/bibles/services/server-fns';
import {
  type CourseOutline,
  courseTotals,
  recommendedAction,
  type VocabularyEntry,
} from '../../../features/courses/schemas/course-units';
import { parseSubjectSearch } from '../../../features/courses/schemas/vocabulary-search';
import {
  createCourseBook,
  getCourseDirections,
  getCourseOutline,
  listCourseVocabulary,
} from '../../../features/courses/services/server-fns';
import { CourseOverview } from '../../../features/courses/ui/course-overview';
import { QuickEntry } from '../../../features/courses/ui/quick-entry';
import { SubjectOverview } from '../../../features/courses/ui/subject-overview';
import type { CourseStats } from '../../../features/dashboard/schemas/dashboard-models';
import { getDashboard } from '../../../features/dashboard/services/server-fns';
import type { ExamSummary } from '../../../features/exams/schemas/exam-models';
import { listExams } from '../../../features/exams/services/server-fns';
import { getCourse } from '../../../features/import/server-fns';
import {
  type CourseSubject,
  courseNouns,
  directionLabel,
  hasPhotoImport,
  isListCourse,
} from '../../../shared/directions';
import { countNoun } from '../../../shared/format/count';
import { languageSubtitle } from '../../../shared/languages';
import { notFoundOnMissingRecord } from '../../../shared/routing/missing-record';
import { itemsInNextSection } from '../../../shared/session/section-policy';
import { ActionLink } from '../../../shared/ui/action-link';
import { BackLink } from '../../../shared/ui/back-link';
import { BesideKey, KeyLabel } from '../../../shared/ui/key-label';
import { PageLayout } from '../../../shared/ui/page-layout';
import { rowLinkClass } from '../../../shared/ui/page-styles';
import { CourseExams } from './-course-exams';
import { coursePlaces, PlaceLearnLink } from './-course-place';
import {
  type EntryCourse,
  TermEntryForm,
  TextEntryForm,
  useCourseEntryActions,
  VocabularyEntryForm,
} from './-entry-forms';
import { SelectionActions } from './-selection-actions';

type ScreenCourse = EntryCourse & { readonly name: string };

const PracticeLink = ({
  courseId,
  ready,
}: {
  readonly courseId: string;
  readonly ready: number;
}) => (
  <ActionLink
    enter={true}
    params={{ courseId }}
    to="/courses/$courseId/practice"
  >
    {countNoun(ready, 'Karte', 'Karten')} üben
  </ActionLink>
);

// Practice comes first while cards are ready, then the next words to learn
// in course order: each book's own words before its units. A course without
// vocabulary starts with a photographed page.
const coursePrimaryAction = ({
  courseId,
  isEmpty,
  outline,
  ready,
  subject,
}: {
  readonly courseId: string;
  readonly isEmpty: boolean;
  readonly outline: CourseOutline;
  readonly ready: number;
  readonly subject: CourseSubject;
}): ReactNode => {
  const nouns = courseNouns(subject);
  const nextPlace = coursePlaces(outline).find(
    (place) => place.unintroduced > 0,
  );
  if (ready > 0) {
    return <PracticeLink courseId={courseId} ready={ready} />;
  }
  if (nextPlace !== undefined) {
    const recommendation = recommendedAction(nextPlace);
    const recommendedDirection =
      recommendation?.kind === 'learn'
        ? nextPlace.directions.find(
            (progress) => progress.direction === recommendation.direction,
          )
        : undefined;
    if (recommendedDirection === undefined) {
      return (
        <PlaceLearnLink
          courseId={courseId}
          direction={undefined}
          enter={true}
          selection={nextPlace.selection}
        >
          {`Neue ${nouns.plural} kennenlernen`}
        </PlaceLearnLink>
      );
    }
    // The key is labelled without its direction, which stands beside it
    // and stays part of its name.
    const direction = directionLabel(recommendedDirection.direction, subject);
    return (
      <>
        <PlaceLearnLink
          courseId={courseId}
          direction={recommendedDirection.direction}
          enter={true}
          selection={nextPlace.selection}
        >
          <KeyLabel beside={` · ${direction}`}>
            {`${countNoun(
              itemsInNextSection(recommendedDirection.unintroduced),
              nouns.singular,
              nouns.plural,
            )} kennenlernen`}
          </KeyLabel>
        </PlaceLearnLink>
        <BesideKey>{direction}</BesideKey>
      </>
    );
  }
  if (isEmpty) {
    return (
      <ActionLink
        enter={true}
        params={{ courseId }}
        to="/courses/$courseId/import"
      >
        Seite fotografieren
      </ActionLink>
    );
  }
  return null;
};

const SettingsLink = ({ courseId }: { readonly courseId: string }) => (
  <ActionLink
    aria-label="Einstellungen"
    params={{ courseId }}
    title="Einstellungen"
    to="/courses/$courseId/settings"
    variant="icon"
  >
    <SettingsIcon aria-hidden={true} className="size-5" />
  </ActionLink>
);

type LanguageScreenProps = {
  readonly course: ScreenCourse;
  readonly entries: ReadonlyArray<VocabularyEntry>;
  readonly exams: ReadonlyArray<ExamSummary>;
  readonly outline: CourseOutline;
  readonly stats: CourseStats | undefined;
};

const LanguageScreen = ({
  course,
  entries,
  exams,
  outline,
  stats,
}: LanguageScreenProps) => {
  const router = useRouter();
  const isEmpty = courseTotals(outline).entries === 0;
  return (
    <CourseOverview
      createBook={async (name) => {
        const { bookId } = await createCourseBook({
          data: { courseId: course.id, name },
        });
        await router.navigate({
          params: { courseId: course.id, bookId },
          to: '/courses/$courseId/books/$bookId',
        });
      }}
      importAction={
        isEmpty ? null : (
          <ActionLink
            params={{ courseId: course.id }}
            to="/courses/$courseId/import"
            variant="quiet"
          >
            Seite fotografieren
          </ActionLink>
        )
      }
      languageLabel={languageSubtitle(course.name, course.targetLanguage)}
      outline={outline}
      primaryAction={coursePrimaryAction({
        courseId: course.id,
        isEmpty,
        outline,
        ready: stats?.ready ?? 0,
        subject: course,
      })}
      quickEntry={
        outline.books.length === 0 ? null : (
          <QuickEntry
            outline={outline}
            renderForm={(place) => (
              <VocabularyEntryForm
                course={course}
                entries={entries}
                place={place}
              />
            )}
          />
        )
      }
      renderBookLink={(book) => (
        <Link
          className={rowLinkClass}
          params={{ courseId: course.id, bookId: book.id }}
          to="/courses/$courseId/books/$bookId"
        >
          {book.name}
        </Link>
      )}
      examSection={<CourseExams course={course} exams={exams} />}
      vocabularyAction={
        <ActionLink
          params={{ courseId: course.id }}
          search={{ filter: 'all' }}
          to="/courses/$courseId/vocabulary"
          variant="quiet"
        >
          Vokabelliste
        </ActionLink>
      }
    />
  );
};

// Practice comes first while cards are ready, then the terms or texts not
// yet learned. A subject or collection has one direction, so learning names
// no direction.
const subjectPrimaryAction = (
  course: ScreenCourse,
  entries: ReadonlyArray<VocabularyEntry>,
  ready: number,
): ReactNode => {
  const courseId = course.id;
  const nouns = courseNouns(course);
  const unintroduced = entries.filter((entry) => !entry.introduced).length;
  if (ready > 0) {
    return <PracticeLink courseId={courseId} ready={ready} />;
  }
  if (unintroduced === 0) {
    return null;
  }
  return (
    <PlaceLearnLink
      courseId={courseId}
      direction={undefined}
      enter={true}
      selection={null}
    >
      {countNoun(
        itemsInNextSection(unintroduced),
        nouns.singular,
        nouns.plural,
      )}{' '}
      kennenlernen
    </PlaceLearnLink>
  );
};

type SubjectScreenProps = {
  readonly course: ScreenCourse;
  readonly directions: LoaderDirections;
  readonly entries: ReadonlyArray<VocabularyEntry>;
  readonly exams: ReadonlyArray<ExamSummary>;
  readonly stats: CourseStats | undefined;
  readonly bibles: ReadonlyArray<BibleSummary>;
};

const SubjectScreen = ({
  course,
  directions,
  entries,
  exams,
  stats,
  bibles,
}: SubjectScreenProps) => {
  const { filter } = Route.useSearch();
  const entryActions = useCourseEntryActions(course, entries, null);
  return (
    <SubjectOverview
      enabledDirections={directions}
      entries={entries}
      entryActions={entryActions}
      examSection={<CourseExams course={course} exams={exams} />}
      entryForm={
        course.kind === 'texts' ? (
          <TextEntryForm bibles={bibles} course={course} entries={entries} />
        ) : (
          <TermEntryForm course={course} entries={entries} />
        )
      }
      initialFilter={filter ?? 'all'}
      name={course.name}
      photoAction={
        hasPhotoImport(course.kind) ? (
          <ActionLink
            params={{ courseId: course.id }}
            to="/courses/$courseId/import"
            variant="quiet"
          >
            Notizen fotografieren
          </ActionLink>
        ) : null
      }
      primaryAction={subjectPrimaryAction(course, entries, stats?.ready ?? 0)}
      renderStudyAction={(action) => (
        <SelectionActions
          action={action}
          courseId={course.id}
          search={{
            entries: action.entryIds.join(','),
            filter: action.list.filter,
          }}
          sentences={false}
        />
      )}
      subject={course}
    />
  );
};

// A language is organised into books and units; a subject is one list of
// terms and a collection one list of texts.
const CourseScreen = () => {
  const { bibles, course, directions, entries, exams, outline, stats } =
    Route.useLoaderData();
  return (
    <PageLayout
      backControl={<BackLink to="/">Übersicht</BackLink>}
      title={course.name}
      titleAction={<SettingsLink courseId={course.id} />}
    >
      {isListCourse(course.kind) ? (
        <SubjectScreen
          bibles={bibles}
          course={course}
          directions={directions}
          entries={entries}
          exams={exams}
          stats={stats}
        />
      ) : (
        <LanguageScreen
          course={course}
          entries={entries}
          exams={exams}
          outline={outline}
          stats={stats}
        />
      )}
    </PageLayout>
  );
};

type LoaderDirections = Awaited<ReturnType<typeof getCourseDirections>>;

export const Route = createFileRoute('/courses/$courseId/')({
  onError: notFoundOnMissingRecord,
  validateSearch: parseSubjectSearch,
  loader: async ({ params }) => {
    // Bibles are looked up in from any collection, so they are listed for
    // every course; the list is short and cheap.
    const [course, outline, directions, entries, dashboard, bibles, exams] =
      await Promise.all([
        getCourse({ data: params.courseId }),
        getCourseOutline({ data: params.courseId }),
        getCourseDirections({ data: params.courseId }),
        listCourseVocabulary({ data: params.courseId }),
        getDashboard(),
        listBibles(),
        listExams({ data: { courseId: params.courseId } }),
      ]);
    return {
      bibles,
      course,
      directions,
      entries,
      exams,
      outline,
      stats: dashboard.perCourse.find((stats) => stats.courseId === course.id),
    };
  },
  component: CourseScreen,
});
