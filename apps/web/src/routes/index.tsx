import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from '@tanstack/react-router';
import { type RefObject, useRef } from 'react';
import { HomeShell } from '../app/home-shell';
import { SignInPanel } from '../features/access/ui/sign-in-panel';
import { createSubject } from '../features/courses/services/server-fns';
import { NewSubjectDialog } from '../features/courses/ui/new-subject-dialog';
import {
  busiestCourse,
  type DashboardData,
  fragileCandidates,
  todayActionLabel,
  totalReady,
} from '../features/dashboard/schemas/dashboard-models';
import { getDashboard } from '../features/dashboard/services/server-fns';
import { CourseFloor } from '../features/dashboard/ui/course-floor';
import { courseLinkClass } from '../features/dashboard/ui/course-name-styles';
import { FragileStage } from '../features/dashboard/ui/fragile-stage';
import { StartStage } from '../features/dashboard/ui/start-stage';
import { TodayPanel } from '../features/dashboard/ui/today-panel';
import {
  discardImportSession,
  listAudioRecoveryPages,
  listCourses,
  listPendingImportSessions,
  retryAudio,
} from '../features/import/server-fns';
import { clearUploadQueueIfSession } from '../features/import/services/upload-queue-persistence';
import { AudioRecoveryPages } from '../features/import/ui/audio-recovery-pages';
import { PendingImportSessions } from '../features/import/ui/pending-import-sessions';
import { StudySelectionButton } from '../features/practice/ui/study-selection-button';
import { authClient, rejectAuthError } from '../shared/auth/client';
import { getSessionUser } from '../shared/auth/session-fn';
import { earliestDate } from '../shared/dates/learning-date';
import {
  type CourseSubject,
  courseNouns,
  isListCourse,
} from '../shared/directions';
import { countNoun } from '../shared/format/count';
import { ActionLink } from '../shared/ui/action-link';

type CourseName = {
  readonly id: string;
  readonly name: string;
};

type TodayProps = {
  readonly dashboard: DashboardData;
  readonly courses: ReadonlyArray<CourseName>;
  readonly headingRef: RefObject<HTMLHeadingElement | null>;
};

// The courses on the floor start sittings; the "Heute" action is a shortcut
// to the busiest one and says so when the total spans several courses. It
// is the key of the page, which Enter presses.
const Today = ({ dashboard, courses, headingRef }: TodayProps) => {
  const ready = totalReady(dashboard.perCourse);
  const busiest = busiestCourse(dashboard.perCourse);
  const busiestName = courses.find(
    (course) => course.id === busiest?.courseId,
  )?.name;
  return (
    <TodayPanel
      action={
        busiest === undefined || busiestName === undefined ? null : (
          <ActionLink
            enter={true}
            params={{ courseId: busiest.courseId }}
            to="/courses/$courseId/practice"
          >
            {todayActionLabel(
              { name: busiestName, ready: busiest.ready },
              ready,
            )}
          </ActionLink>
        )
      }
      cardsToday={dashboard.cardsToday}
      headingRef={headingRef}
      nextDueAt={earliestDate(
        dashboard.perCourse.map((stats) => stats.nextDueAt),
      )}
      ready={ready}
      reviewsToday={dashboard.reviewsToday}
      standsAlone={dashboard.fragile.length === 0}
      streak={dashboard.streak}
      week={dashboard.week}
    />
  );
};

type CoursesProps = {
  readonly dashboard: DashboardData;
  readonly courses: ReadonlyArray<CourseSubject & CourseName>;
};

// Each course starts its own sittings; a new subject or collection is
// created from below its courses and opens with its first entry. An empty
// course's first step is the key of the page while nothing is ready.
const Courses = ({ dashboard, courses }: CoursesProps) => {
  const navigate = useNavigate();
  const startVariant =
    totalReady(dashboard.perCourse) === 0 ? 'primary' : 'quiet';
  return (
    <CourseFloor
      bleed={true}
      courses={courses}
      renderCourseLink={(course, name) => (
        <Link
          className={courseLinkClass}
          params={{ courseId: course.id }}
          to="/courses/$courseId"
        >
          {name}
        </Link>
      )}
      renderLearnAction={(course) => (
        <ActionLink
          params={{ courseId: course.id }}
          to="/courses/$courseId"
          variant="quiet"
        >
          Neue {courseNouns(course).plural} kennenlernen
        </ActionLink>
      )}
      renderPracticeAction={(course) => (
        <ActionLink
          params={{ courseId: course.id }}
          to="/courses/$courseId/practice"
          variant="quiet"
        >
          {countNoun(
            dashboard.perCourse.find((item) => item.courseId === course.id)
              ?.ready ?? 0,
            'Karte',
            'Karten',
          )}{' '}
          üben
        </ActionLink>
      )}
      renderStartAction={(course) =>
        isListCourse(course.kind) ? (
          <ActionLink
            params={{ courseId: course.id }}
            to="/courses/$courseId"
            variant={startVariant}
          >
            Ersten {courseNouns(course).singular} eintragen
          </ActionLink>
        ) : (
          <ActionLink
            params={{ courseId: course.id }}
            to="/courses/$courseId/import"
            variant={startVariant}
          >
            Erste Seite fotografieren
          </ActionLink>
        )
      }
      stats={dashboard.perCourse}
      renderNewSubjectAction={(kind) => (
        <NewSubjectDialog
          courses={courses}
          createSubject={async (name) => {
            const { courseId } = await createSubject({
              data: { name, kind },
            });
            await navigate({
              to: '/courses/$courseId',
              params: { courseId },
            });
          }}
          kind={kind}
        />
      )}
    />
  );
};

const Home = () => {
  const { user, courses, pendingImportSessions, audioRecovery, dashboard } =
    Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();
  const todayHeadingRef = useRef<HTMLHeadingElement>(null);

  return (
    <HomeShell
      accountLinks={
        user?.admin === true ? (
          <ActionLink to="/people" variant="quiet-muted">
            Personen
          </ActionLink>
        ) : (
          <ActionLink to="/passkeys" variant="quiet-muted">
            Passkeys
          </ActionLink>
        )
      }
      onSignOut={async () => {
        await authClient.signOut();
        await router.invalidate();
      }}
      signIn={
        <SignInPanel
          joinLink={
            <ActionLink to="/join" variant="quiet">
              Einladung oder Wiederherstellungscode einlösen
            </ActionLink>
          }
          signInWithGithub={async () => {
            rejectAuthError(
              await authClient.signIn.social({
                provider: 'github',
                callbackURL: '/',
              }),
            );
          }}
          signInWithPasskey={async () => {
            rejectAuthError(await authClient.signIn.passkey());
            await router.invalidate();
          }}
        />
      }
      user={dashboard === null ? null : user}
    >
      {dashboard === null ? null : (
        <StartStage
          floor={<Courses courses={courses} dashboard={dashboard} />}
          today={
            <Today
              courses={courses}
              dashboard={dashboard}
              headingRef={todayHeadingRef}
            />
          }
        >
          <div className="mt-10 flex flex-col gap-10 empty:hidden">
            <AudioRecoveryPages
              onRecovered={() => router.invalidate({ sync: true })}
              onRetry={(page) => retryAudio({ data: page.id })}
              pages={audioRecovery}
            />

            <PendingImportSessions
              fallbackFocusRef={todayHeadingRef}
              onDiscard={async (session) => {
                await discardImportSession({ data: session.id });
                await clearUploadQueueIfSession(session.courseId, session.id);
                await router.invalidate({ sync: true });
              }}
              renderSessionAction={(session, label) =>
                session.isComplete ? (
                  <ActionLink
                    aria-label={`Stapel fortsetzen: ${label}`}
                    params={{ sessionId: session.id }}
                    to="/imports/$sessionId/review"
                    variant="quiet"
                  >
                    Stapel fortsetzen
                  </ActionLink>
                ) : (
                  <span className="text-muted-foreground">
                    Verarbeitung läuft …
                  </span>
                )
              }
              sessions={pendingImportSessions}
            />
          </div>

          <FragileStage
            after={courses.length}
            candidates={fragileCandidates(
              dashboard.fragile,
              dashboard.perCourse,
              courses,
            )}
            renderPracticeAction={(group, label) => (
              <StudySelectionButton
                courseId={group.courseId}
                entryIds={group.entryIds}
                open={(selection) =>
                  navigate({
                    params: { courseId: group.courseId },
                    search: { selection, mode: 'practice', from: 'fragile' },
                    to: '/courses/$courseId/study',
                  })
                }
                variant="quiet"
              >
                {label}
              </StudySelectionButton>
            )}
          />
        </StartStage>
      )}
    </HomeShell>
  );
};

export const Route = createFileRoute('/')({
  loader: async () => {
    const user = await getSessionUser();
    if (user === null) {
      return {
        user: null,
        courses: [],
        pendingImportSessions: [],
        audioRecovery: [],
        dashboard: null,
      } as const;
    }
    const [courses, pendingImportSessions, audioRecovery, dashboard] =
      await Promise.all([
        listCourses(),
        listPendingImportSessions(),
        listAudioRecoveryPages(),
        getDashboard(),
      ]);
    return {
      user,
      courses,
      pendingImportSessions,
      audioRecovery,
      dashboard,
    } as const;
  },
  component: Home,
});
