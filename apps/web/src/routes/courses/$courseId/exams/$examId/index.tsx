import {
  createFileRoute,
  useNavigate,
  useRouter,
} from '@tanstack/react-router';
import { PencilIcon } from 'lucide-react';
import { useState } from 'react';
import type { ExamDetail } from '../../../../../features/exams/schemas/exam-models';
import { startExamRound } from '../../../../../features/exams/services/server-fns';
import {
  failureText,
  missedPracticeSearch,
} from '../../../../../features/exams/ui/exam-figures';
import { ExamOverview } from '../../../../../features/exams/ui/exam-overview';
import { getCourse } from '../../../../../features/import/server-fns';
import { notFoundOnMissingRecord } from '../../../../../shared/routing/missing-record';
import { ActionLink } from '../../../../../shared/ui/action-link';
import { BackLink } from '../../../../../shared/ui/back-link';
import { Button } from '../../../../../shared/ui/button';
import { ConfirmDialog } from '../../../../../shared/ui/confirm-dialog';
import { faultClass } from '../../../../../shared/ui/fault-styles';
import { BesideKey, KeyLabel } from '../../../../../shared/ui/key-label';
import { PageLayout } from '../../../../../shared/ui/page-layout';
import { actionRowClass } from '../../../../../shared/ui/page-styles';
import { getExamOfCourse } from '../-exam-of-course';

const roundPage = (exam: ExamDetail, roundId: string) =>
  ({
    params: { courseId: exam.courseId, examId: exam.id, roundId },
    to: '/courses/$courseId/exams/$examId/rounds/$roundId',
  }) as const;

// An open round is continued. Starting over gives it up, which the round
// history then shows as given up. A start the server refuses, such as from a
// page loaded before a round began elsewhere, reloads the test so that the
// open round shows. A round started before the test lost its learned cards
// can still be continued, but no new one can start.
const RoundControls = ({
  exam,
  canStart,
}: {
  readonly exam: ExamDetail;
  readonly canStart: boolean;
}) => {
  const navigate = useNavigate();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const { roundId } = await startExamRound({
        data: { examId: exam.id, replacing: exam.openRound?.id ?? null },
      });
      await navigate(roundPage(exam, roundId));
    } catch (cause) {
      setConfirming(false);
      await router.invalidate();
      setStatus(
        failureText(cause, 'Die Testrunde konnte nicht gestartet werden.'),
      );
      setBusy(false);
    }
  };
  const { openRound } = exam;
  return (
    <div className={actionRowClass}>
      {openRound === null ? (
        <Button disabled={busy} enter={true} onClick={start}>
          {busy ? 'Wird vorbereitet …' : 'Runde starten'}
        </Button>
      ) : (
        <>
          {/* How far the round is stands beside the key and stays part of
              its name. */}
          <ActionLink enter={true} {...roundPage(exam, openRound.id)}>
            <KeyLabel
              beside={` (${openRound.answered} von ${openRound.total})`}
            >
              Runde fortsetzen
            </KeyLabel>
          </ActionLink>
          <BesideKey>
            {`${openRound.answered} von ${openRound.total} beantwortet`}
          </BesideKey>
          {canStart ? (
            <Button onClick={() => setConfirming(true)} variant="quiet">
              Neu beginnen
            </Button>
          ) : null}
        </>
      )}
      {status === null ? null : (
        <p className={`w-full ${faultClass}`} role="alert">
          {status}
        </p>
      )}
      <ConfirmDialog
        busy={busy}
        cancelLabel="Weitermachen"
        confirmLabel="Neue Runde starten"
        description="Die angefangene Runde zählt dann als abgebrochen und nicht für deinen Stand."
        onCancel={() => setConfirming(false)}
        onConfirm={start}
        open={confirming}
        title="Neue Runde starten?"
      />
    </div>
  );
};

const ExamScreen = () => {
  const { course, exam } = Route.useLoaderData();
  const { missed } = exam.readiness;
  const { learned, unlearned, unlearnedEntryIds, switchedOff } = exam.cards;
  // While no card is learned and no round is open, learning the cards is the
  // page's key. Otherwise it is a link beside the notice.
  const learnLink = (key: boolean) => (
    <ActionLink
      className="w-fit"
      enter={key}
      params={{ courseId: course.id }}
      search={{
        mode: 'learn',
        entries: unlearnedEntryIds.join(','),
        exam: exam.id,
      }}
      to="/courses/$courseId/study"
      variant={key ? 'primary' : 'quiet'}
    >
      Jetzt kennenlernen
    </ActionLink>
  );
  const learnable = unlearned > switchedOff;
  const learnKey = learnable ? learnLink(true) : null;
  const roundsAsked = learned > 0 || exam.openRound !== null;
  return (
    <PageLayout
      backControl={
        <BackLink params={{ courseId: course.id }} to="/courses/$courseId">
          {course.name}
        </BackLink>
      }
      title={exam.name}
      titleAction={
        <ActionLink
          aria-label="Test bearbeiten"
          params={{ courseId: course.id, examId: exam.id }}
          title="Test bearbeiten"
          to="/courses/$courseId/exams/$examId/edit"
          variant="icon"
        >
          <PencilIcon aria-hidden={true} className="size-5" />
        </ActionLink>
      }
    >
      <ExamOverview
        exam={exam}
        keyAction={
          roundsAsked ? (
            <RoundControls canStart={learned > 0} exam={exam} />
          ) : (
            learnKey
          )
        }
        learnAction={learnable && roundsAsked ? learnLink(false) : null}
        practiceMissedAction={
          missed.length === 0 ? null : (
            <ActionLink
              className="w-fit"
              params={{ courseId: course.id }}
              search={{
                mode: 'practice',
                ...missedPracticeSearch(missed),
                exam: exam.id,
              }}
              to="/courses/$courseId/study"
              variant="quiet"
            >
              Diese Fehler üben
            </ActionLink>
          )
        }
        subject={course}
      />
    </PageLayout>
  );
};

export const Route = createFileRoute('/courses/$courseId/exams/$examId/')({
  onError: notFoundOnMissingRecord,
  loader: async ({ params }) => {
    const [course, exam] = await Promise.all([
      getCourse({ data: params.courseId }),
      getExamOfCourse(params.courseId, params.examId),
    ]);
    return { course, exam };
  },
  component: ExamScreen,
});
