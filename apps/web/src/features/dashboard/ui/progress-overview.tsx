import { countNoun } from '../../../shared/format/count';
import {
  type CourseSummary,
  type DashboardData,
  fragileCandidates,
  totalReady,
} from '../schemas/dashboard-models';
import { CourseFloor } from './course-floor';
import { FragileStage } from './fragile-stage';
import { WeekStrip } from './week-strip';

type ProgressOverviewProps = {
  readonly name: string;
  readonly courses: ReadonlyArray<CourseSummary>;
  readonly dashboard: DashboardData;
};

const todayLine = (dashboard: DashboardData): string =>
  dashboard.reviewsToday === 0
    ? 'Heute noch nicht geübt'
    : `Heute ${countNoun(dashboard.cardsToday, 'Karte', 'Karten')} geübt, ${countNoun(
        dashboard.reviewsToday,
        'Antwort',
        'Antworten',
      )}`;

// The administrator's read-only view of another person: what that person's
// overview shows, without anything that starts or changes practice.
export const ProgressOverview = ({
  name,
  courses,
  dashboard,
}: ProgressOverviewProps) => (
  <div className="flex flex-col">
    <section className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <h2 className="font-display text-2xl">
        {countNoun(totalReady(dashboard.perCourse), 'Karte', 'Karten')} bereit
      </h2>
      <WeekStrip
        detail={todayLine(dashboard)}
        streak={dashboard.streak}
        week={dashboard.week}
      />
    </section>
    {courses.length === 0 ? (
      <p className="mt-8 text-muted-foreground">
        {name} hat noch keine Sprachen, Fächer oder Sammlungen. Sie erscheinen
        nach der ersten Anmeldung.
      </p>
    ) : (
      <div className="mt-8">
        <CourseFloor
          courses={courses}
          renderCourseLink={null}
          renderLearnAction={() => null}
          renderNewSubjectAction={null}
          renderPracticeAction={() => null}
          renderStartAction={() => null}
          stats={dashboard.perCourse}
        />
      </div>
    )}
    <FragileStage
      after={courses.length}
      candidates={fragileCandidates(
        dashboard.fragile,
        dashboard.perCourse,
        courses,
      )}
      renderPracticeAction={null}
    />
  </div>
);
