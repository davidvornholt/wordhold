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
import { dropInTurn } from '../../../shared/letters/entrance';
import type { FittedWord } from '../../../shared/letters/fitted-words';
import { StandingWord } from '../../../shared/letters/standing-word';
import { WordFit } from '../../../shared/letters/word-fit';
import {
  type CourseStats,
  hasAvailablePractice,
} from '../schemas/dashboard-models';
import { courseNameClass } from './course-name-styles';
import { KnownBar } from './known-bar';

type Course = CourseSubject & {
  readonly id: string;
  readonly name: string;
};

type CourseFloorProps = {
  readonly courses: ReadonlyArray<Course>;
  readonly stats: ReadonlyArray<CourseStats>;
  // Makes a course's name the link into the course itself, which is where
  // everything but today's practice lives. Null where the floor is only
  // read.
  readonly renderCourseLink:
    | ((course: Course, name: ReactNode) => ReactNode)
    | null;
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

// What separates the parts of a line. The no-break space keeps the dot with
// the part before it where the line breaks.
const partBreak = '\u00A0· ';

// A count stays on one line with what it counts.
const counted = (count: number, singular: string, plural: string): string =>
  countNoun(count, singular, plural).replace(' ', '\u00A0');

const readyDetail = (stats: CourseStats): string =>
  [
    stats.due === 0
      ? null
      : `${counted(stats.due, 'Wiederholung', 'Wiederholungen')} fällig`,
    stats.firstReviews === 0
      ? null
      : `${counted(stats.firstReviews, 'Karte', 'Karten')} zum ersten Mal`,
  ]
    .filter((part): part is string => part !== null)
    .map((part) => `${partBreak}${part}`)
    .join('');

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
          <b className="whitespace-nowrap font-[650] text-foreground">
            {stats.ready} bereit
          </b>
          {readyDetail(stats)}
        </p>
      ) : (
        <p className={lineClass}>
          <span className="whitespace-nowrap">Nichts fällig</span>
          {resting === null ? '' : `${partBreak}${resting}`}
        </p>
      )}
      <p className={lineClass}>
        {stats.known} von {stats.entries} sicher
      </p>
      <KnownBar entries={stats.entries} known={stats.known} />
    </>
  );
};

// A name up to this long stands on the floor in letters. A longer one would
// have to stand very small in a narrow column, so it is set as text.
const mostStandingLetters = 18;
// Names up to this long stand at one size, so a row of ordinary names is
// even. A longer one stands as large as its own column allows.
const mostEvenLetters = 12;

const lettersOf = (name: string): number => [...name].length;

const stands = (name: string): boolean =>
  lettersOf(name) <= mostStandingLetters;

// The largest size of the names that stand on the floor.
const nameSize = '[--word-max:2.375rem] sm:[--word-max:2.75rem]';

type CourseNameProps = {
  readonly course: Course;
  // The ordinary names on this floor, which stand at one size where their
  // columns are equally wide: the longest of them sets it.
  readonly even: ReadonlyArray<FittedWord>;
  // The course's place on the floor, counted from the left.
  readonly position: number;
  readonly renderLink: CourseFloorProps['renderCourseLink'];
};

// A course's name stands on the floor in letters that are straight, as the
// name of the app does: they rock when the pointer passes and settle again.
const CourseName = ({
  course,
  even,
  position,
  renderLink,
}: CourseNameProps) => {
  if (!stands(course.name)) {
    // Two lines are what the room above the floor holds where the courses
    // stand side by side.
    const text = (
      <span
        className={`sm:line-clamp-2 ${renderLink === null ? '' : 'decoration-[3px] underline-offset-2 hover:underline'}`}
        title={course.name}
      >
        {course.name}
      </span>
    );
    return (
      <h3 className={`pb-1.5 ${courseNameClass}`}>
        {renderLink === null ? text : renderLink(course, text)}
      </h3>
    );
  }
  const word = (
    <StandingWord
      entrance={dropInTurn(position)}
      hold="mark"
      text={course.name}
    />
  );
  return (
    <h3 className="flex">
      <WordFit
        as="span"
        className={`flex items-end ${nameSize}`}
        fit="each"
        words={[{ text: course.name, hold: 'mark' }, ...even]}
      >
        {renderLink === null ? word : renderLink(course, word)}
      </WordFit>
    </h3>
  );
};

type CourseColumnProps = {
  readonly course: Course;
  readonly stats: CourseStats | undefined;
  readonly name: ReactNode;
  // The floor under the name.
  readonly ruleClass: string;
  readonly action: ReactNode;
  readonly startAction: ReactNode;
};

// A course is a column of the floor: its name stands on it, and under it
// are the course's state and what to do next.
const CourseColumn = ({
  course,
  stats,
  name,
  ruleClass,
  action,
  startAction,
}: CourseColumnProps) => {
  const nouns = courseNouns(course);
  // A subject's or collection's name says what it is; a language course may
  // need its language spelled out.
  const subtitle = isListCourse(course.kind)
    ? null
    : languageSubtitle(course.name, course.targetLanguage);
  return (
    <li className="flex min-w-0 flex-col sm:flex-[1_1_13rem]">
      {/* The names of a row stand on one line, whatever their size. They
          are drawn over the floors of the row, each of which runs across
          the window, so that the tail of a letter lies over the floor. */}
      <div className="@container stands-on-rule z-1 flex items-end pe-4 sm:h-(--name-room) sm:pe-6">
        {name}
      </div>
      <div aria-hidden="true" className={ruleClass} />
      <div className="flex flex-col items-start gap-0.5 pe-4 pt-2.5 sm:pt-3">
        {subtitle === null ? null : (
          <p className="text-muted-foreground text-sm">{subtitle}</p>
        )}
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

// A course wants a column this wide, and a stretch the columns of its
// courses, so as many courses as fit stand in one row and share it evenly.
// A stretch with more courses than these takes rows of its own. One without
// any is as wide as its explanation.
const widthsByCourses = [
  'sm:flex-[1_1_14.5rem]',
  'sm:flex-[2_1_29rem]',
  'sm:flex-[3_1_43.5rem]',
  'sm:flex-[4_1_58rem]',
];
const stretchWidth = (courses: number): string =>
  courses === 0
    ? 'sm:flex-[0_1_17rem]'
    : (widthsByCourses[courses - 1] ?? 'sm:flex-[1_1_100%]');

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

// Every course stands on one floor: its name in letters, and under the
// floor its state and what to do next. Where the floor bleeds, it runs
// across the whole window.
export const CourseFloor = ({
  courses,
  stats,
  renderCourseLink,
  renderPracticeAction,
  renderLearnAction,
  renderStartAction,
  renderNewSubjectAction,
  bleed = false,
}: CourseFloorProps) => {
  const even = courses
    .filter((course) => lettersOf(course.name) <= mostEvenLetters)
    .map((course): FittedWord => ({ text: course.name, hold: 'mark' }));
  const ruleClass = bleed ? 'floor' : 'h-(--rule-shelf) bg-foreground';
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
    <div
      className={`isolate flex flex-col gap-y-8 [--name-room:4.75rem] sm:flex-row sm:flex-wrap sm:gap-y-10 ${bleed ? 'page-column' : ''}`}
    >
      {shown.map(({ kind, heading, intro, listed }) => (
        <section
          className={`relative flex flex-col sm:min-w-52 ${stretchWidth(listed.length)}`}
          key={kind}
        >
          <h2 className="eyebrow max-sm:mb-3.5 sm:absolute sm:top-0">
            {heading}
          </h2>
          {listed.length === 0 ? (
            // A kind without courses is an empty stretch of the floor.
            <div aria-hidden="true" className="max-sm:hidden">
              <div className="h-(--name-room)" />
              <div className={ruleClass} />
            </div>
          ) : (
            <ul className="flex flex-col gap-y-7 sm:flex-row sm:flex-wrap sm:gap-y-10">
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
                    name={
                      <CourseName
                        course={course}
                        position={courses.indexOf(course)}
                        renderLink={renderCourseLink}
                        even={even}
                      />
                    }
                    ruleClass={ruleClass}
                    startAction={renderStartAction(course)}
                    stats={courseStats}
                  />
                );
              })}
            </ul>
          )}
          {renderNewSubjectAction === null || kind === 'language' ? null : (
            // At the bottom of its stretch, so these actions of one row stand
            // on one line.
            <div
              className={`flex flex-col items-start pe-4 ${listed.length === 0 ? 'sm:pt-3' : 'mt-auto pt-1'}`}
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
  );
};
