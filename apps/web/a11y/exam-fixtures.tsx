import { PencilIcon } from 'lucide-react';
import type {
  ExamDetail,
  ExamSummary,
} from '../src/features/exams/schemas/exam-models';
import { ExamForm } from '../src/features/exams/ui/exam-form';
import { ExamSection } from '../src/features/exams/ui/exam-list';
import { ExamOverview } from '../src/features/exams/ui/exam-overview';
import type { CourseSubject } from '../src/shared/directions';
import { Button } from '../src/shared/ui/button';
import { BesideKey, KeyLabel } from '../src/shared/ui/key-label';
import { PageLayout } from '../src/shared/ui/page-layout';
import { actionRowClass, rowLinkClass } from '../src/shared/ui/page-styles';
import { englishSubject } from './course-fixture-data';
import { courseEntries } from './exam-fixture-data';
import {
  fixtureBackControl,
  fixtureControl,
  fixtureIconControl,
  fixtureKey,
} from './fixture-controls';
import { navigateToFixture } from './fixture-state';

const courseName = 'English A2';

const examLink = (exam: ExamSummary) => (
  <button
    className={rowLinkClass}
    onClick={() => navigateToFixture('exam')}
    type="button"
  >
    {exam.name}
  </button>
);

// The tests section of a course's page.
export const FixtureExamSection = ({
  exams,
  subject,
}: {
  readonly exams: ReadonlyArray<ExamSummary>;
  readonly subject: CourseSubject;
}) => (
  <ExamSection
    exams={exams}
    newExamAction={fixtureControl('Neuer Test', 'exam-new', 'quiet')}
    renderExamLink={examLink}
    subject={subject}
  />
);

// The round's key as its route sets it: how far an open round is stands
// beside the key and stays part of its name.
const roundAction = (exam: ExamDetail) => (
  <div className={actionRowClass}>
    {exam.openRound === null ? (
      fixtureKey('Runde starten', 'study-session')
    ) : (
      <>
        <Button
          enter={true}
          onClick={() => navigateToFixture('study-session')}
          variant="primary"
        >
          <KeyLabel
            beside={` (${exam.openRound.answered} von ${exam.openRound.total})`}
          >
            Runde fortsetzen
          </KeyLabel>
        </Button>
        <BesideKey>
          {`${exam.openRound.answered} von ${exam.openRound.total} beantwortet`}
        </BesideKey>
        <Button variant="quiet">Neu beginnen</Button>
      </>
    )}
  </div>
);

export const ExamFixture = ({ exam }: { readonly exam: ExamDetail }) => (
  <PageLayout
    backControl={fixtureBackControl(courseName, 'course')}
    title={exam.name}
    titleAction={fixtureIconControl(
      'Test bearbeiten',
      'exam-new',
      <PencilIcon aria-hidden={true} className="size-5" />,
    )}
  >
    <ExamOverview
      exam={exam}
      keyAction={roundAction(exam)}
      learnAction={
        <Button
          className="w-fit"
          onClick={() => navigateToFixture('learn-start')}
          variant="quiet"
        >
          Jetzt kennenlernen
        </Button>
      }
      practiceMissedAction={
        <Button
          className="w-fit"
          onClick={() => navigateToFixture('study-session')}
          variant="quiet"
        >
          Diese Fehler üben
        </Button>
      }
      subject={englishSubject}
    />
  </PageLayout>
);

// The course learns only one way round, so the form says that the test's
// other direction is not learned.
export const NewExamFixture = () => (
  <PageLayout
    backControl={fixtureBackControl(courseName, 'course')}
    title="Neuer Test"
  >
    <ExamForm
      cancelControl={fixtureControl('Abbrechen', 'course', 'quiet')}
      courseDirections={['to_target']}
      entries={courseEntries}
      initial={{
        name: '',
        directions: ['to_target', 'to_native'],
        entryIds: [],
      }}
      save={async () => navigateToFixture('exam-fresh')}
      subject={englishSubject}
      submitLabel="Test anlegen"
    />
  </PageLayout>
);
