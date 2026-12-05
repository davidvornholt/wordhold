import type { ReactNode } from 'react';
import { formatLearningDateInline } from '../../../shared/dates/learning-date';
import { useOwnerTimeZone } from '../../../shared/dates/owner-time-zone';
import {
  type CourseNouns,
  type CourseSubject,
  courseNouns,
  isListCourse,
  type ListCourseKind,
} from '../../../shared/directions';
import { countNoun } from '../../../shared/format/count';
import { languageSubtitle } from '../../../shared/languages';
import type { PlannedHeap } from '../../../shared/letters/heap-plan';
import { pourDelay } from '../../../shared/letters/heap-plan';
import { LetterHeap } from '../../../shared/letters/letter-heap';
import {
  type CourseStats,
  hasAvailablePractice,
} from '../schemas/dashboard-models';
import { useFloorHeaps } from './use-floor-heaps';

type Course = CourseSubject & {
  readonly id: string;
  readonly name: string;
};

type CourseFloorProps = {
  readonly courses: ReadonlyArray<Course>;
  readonly stats: ReadonlyArray<CourseStats>;
  // The course's name as a link into the course itself, which is where
  // everything but today's practice lives.
  readonly renderCourseName: (course: Course) => ReactNode;
  readonly renderPracticeAction: (course: Course) => ReactNode;
  readonly renderLearnAction: (course: Course) => ReactNode;
  // What an empty course offers first: photographing a page for a
  // language, typing a term or text for a subject or collection.
  readonly renderStartAction: (course: Course) => ReactNode;
  // Adds a subject or collection; languages come with the app. Null where
  // the floor is only read, which also leaves out a kind without courses.
  readonly renderNewSubjectAction: ((kind: ListCourseKind) => ReactNode) | null;
  // The floor runs across the whole window and sets its courses on the
  // page column itself. Without it, it stays inside the column it is in.
  readonly bleed?: boolean;
};

// A kind of course is a stretch of the floor. Subjects and collections
// explain themselves while they are still empty.
const stretches = [
  { kind: 'language', heading: 'Sprachen', intro: null },
  {
    kind: 'terms',
    heading: 'Fächer',
    intro:
      'In einem Fach lernst du Fachbegriffe mit ihrer Definition, zum Beispiel für Chemie oder Biologie.',
  },
  {
    kind: 'texts',
    heading: 'Sammlungen',
    intro:
      'In einer Sammlung lernst du Texte wortwörtlich auswendig, zum Beispiel Bibelverse oder Gedichte.',
  },
] as const;

const readyDetail = (stats: CourseStats): string =>
  [
    stats.due === 0
      ? null
      : `${countNoun(stats.due, 'Wiederholung', 'Wiederholungen')} fällig`,
    stats.firstReviews === 0
      ? null
      : `${countNoun(stats.firstReviews, 'Karte', 'Karten')} zum ersten Mal`,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');

const restingDetail = (
  stats: CourseStats,
  nouns: CourseNouns,
  timeZone: string,
): string | null => {
  if (stats.unintroduced > 0) {
    return `Neue ${nouns.plural} verfügbar`;
  }
  return stats.nextDueAt === null
    ? null
    : `Nächster Termin ${formatLearningDateInline(stats.nextDueAt, timeZone)}`;
};

const lineClass = 'text-[0.90625rem] text-muted-foreground leading-snug';

// What is ready now, then how much of the course already holds.
const CourseLines = ({
  stats,
  nouns,
}: {
  readonly stats: CourseStats;
  readonly nouns: CourseNouns;
}) => {
  const timeZone = useOwnerTimeZone();
  const resting = restingDetail(stats, nouns, timeZone);
  return (
    <>
      {stats.ready > 0 ? (
        <p className={lineClass}>
          <b className="font-[650] text-foreground">{stats.ready} bereit</b>
          {` · ${readyDetail(stats)}`}
        </p>
      ) : (
        <p className={lineClass}>
          Nichts fällig{resting === null ? '' : ` · ${resting}`}
        </p>
      )}
      <p className={lineClass}>
        {stats.known} von {stats.entries} sicher
      </p>
    </>
  );
};

type CourseColumnProps = {
  readonly course: Course;
  readonly stats: CourseStats | undefined;
  readonly planned: PlannedHeap | undefined;
  // Whether the page is as narrow as a phone, where a heap makes its own
  // room.
  readonly narrow: boolean;
  // The course's place on the floor, counted from the left.
  readonly position: number;
  readonly name: ReactNode;
  readonly action: ReactNode;
  readonly startAction: ReactNode;
};

// A course is a column of the floor: on it the heap of what is ready, one
// loose letter for every card, and under it the course's name, its state
// and what to do next.
const CourseColumn = ({
  course,
  stats,
  planned,
  narrow,
  position,
  name,
  action,
  startAction,
}: CourseColumnProps) => {
  const nouns = courseNouns(course);
  // A subject's or collection's name says what it is; a language course may
  // need its language spelled out.
  const subtitle = isListCourse(course.kind)
    ? null
    : languageSubtitle(course.name, course.targetLanguage);
  const hasHeap = (stats?.ready ?? 0) > 0;
  return (
    <li className="flex min-w-0 flex-col sm:min-w-52 sm:flex-1 sm:basis-52">
      <div
        className={`shelf max-sm:-mx-(--page-margin) max-sm:ps-(--page-margin) sm:h-(--heap-h) ${hasHeap ? 'max-sm:h-21' : 'max-sm:h-7.5'}`}
        // biome-ignore lint/nursery/noInlineStyles: On a phone the room is as high as these letters lie, which the stylesheet cannot know.
        style={narrow && planned ? { blockSize: planned.room } : undefined}
      >
        <LetterHeap
          className="h-full"
          name={course.id}
          plan={planned?.plan}
          pour={
            planned
              ? { delay: pourDelay(position), ceiling: planned.ceiling }
              : undefined
          }
        />
      </div>
      <div className="flex flex-col items-start gap-0.5 pe-4 pt-2.5 sm:pt-11">
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          {name}
          {subtitle === null ? null : (
            <p className="text-muted-foreground text-sm">{subtitle}</p>
          )}
        </div>
        {stats === undefined || stats.entries === 0 ? (
          <>
            <p className={lineClass}>Noch keine {nouns.plural}.</p>
            <div className="mt-2 empty:hidden">{startAction}</div>
          </>
        ) : (
          <>
            <CourseLines nouns={nouns} stats={stats} />
            <div className="empty:hidden">{action}</div>
          </>
        )}
      </div>
    </li>
  );
};

// A stretch with courses takes the floor's width by how many it has; one
// without any is as wide as its explanation.
const widthsByCourses = ['sm:grow', 'sm:grow-2', 'sm:grow-3', 'sm:grow-4'];
const stretchWidth = (courses: number): string =>
  courses === 0
    ? 'sm:flex-[0_1_17rem]'
    : (widthsByCourses[courses - 1] ?? 'sm:grow-4');

const courseAction = (
  stats: CourseStats | undefined,
  practiceAction: ReactNode,
  learnAction: ReactNode,
): ReactNode => {
  if (hasAvailablePractice(stats)) {
    return practiceAction;
  }
  return (stats?.unintroduced ?? 0) > 0 ? learnAction : null;
};

// Every course stands on one floor, which runs across the whole window.
// What is ready lies on it as heaps of loose letters, all of one size, so a
// higher heap is more cards. The names and states are written under it.
export const CourseFloor = ({
  courses,
  stats,
  renderCourseName,
  renderPracticeAction,
  renderLearnAction,
  renderStartAction,
  renderNewSubjectAction,
  bleed = false,
}: CourseFloorProps) => {
  const { floorRef, planned, narrow } = useFloorHeaps(
    courses.map((course) => ({
      courseId: course.id,
      ready: stats.find((item) => item.courseId === course.id)?.ready ?? 0,
      language: course.targetLanguage,
    })),
  );
  const shown = stretches
    .map((stretch) => ({
      ...stretch,
      listed: courses.filter((course) => course.kind === stretch.kind),
    }))
    .filter(
      (stretch) =>
        stretch.listed.length > 0 ||
        (renderNewSubjectAction !== null && stretch.kind !== 'language'),
    );
  return (
    <div className="relative before:absolute before:inset-x-0 before:top-[calc(var(--heap-h)-var(--rule-shelf))] before:h-(--rule-shelf) before:bg-foreground max-sm:before:hidden">
      <div
        className={`flex flex-col gap-y-7 sm:flex-row sm:flex-wrap sm:gap-y-10 ${bleed ? 'page-column' : ''}`}
        ref={floorRef}
      >
        {shown.map(({ kind, heading, intro, listed }) => (
          <section
            className={`relative flex flex-col sm:min-w-52 ${stretchWidth(listed.length)}`}
            key={kind}
          >
            <h2 className="eyebrow max-sm:mb-2 sm:absolute sm:top-[calc(var(--heap-h)+0.75rem)]">
              {heading}
            </h2>
            {listed.length === 0 ? (
              <div className="shelf h-(--heap-h) max-sm:hidden" />
            ) : (
              <ul className="flex flex-col gap-y-5.5 sm:flex-row">
                {listed.map((course) => {
                  const courseStats = stats.find(
                    (item) => item.courseId === course.id,
                  );
                  return (
                    <CourseColumn
                      action={courseAction(
                        courseStats,
                        renderPracticeAction(course),
                        renderLearnAction(course),
                      )}
                      course={course}
                      key={course.id}
                      name={renderCourseName(course)}
                      narrow={narrow}
                      planned={planned.get(course.id)}
                      position={courses.indexOf(course)}
                      startAction={renderStartAction(course)}
                      stats={courseStats}
                    />
                  );
                })}
              </ul>
            )}
            {renderNewSubjectAction === null || kind === 'language' ? null : (
              <div
                className={`flex flex-col items-start pe-4 ${listed.length === 0 ? 'sm:pt-11' : 'pt-1'}`}
              >
                {listed.length === 0 ? (
                  <p className={`max-w-[34ch] ${lineClass}`}>{intro}</p>
                ) : null}
                {renderNewSubjectAction(kind)}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
};
