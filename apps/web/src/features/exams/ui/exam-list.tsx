import { type ReactNode, useId } from 'react';
import { type CourseSubject, courseNouns } from '../../../shared/directions';
import { countNoun } from '../../../shared/format/count';
import {
  bodyTextClass,
  linkedRowClass,
  rowListClass,
  sectionHeadingClass,
  sectionTextClass,
} from '../../../shared/ui/page-styles';
import type { ExamSummary } from '../schemas/exam-models';
import { scorePercent, scoreText } from './exam-figures';

type ExamRowsProps = {
  readonly exams: ReadonlyArray<ExamSummary>;
  readonly subject: CourseSubject;
  readonly renderExamLink: (exam: ExamSummary) => ReactNode;
};

const summary = (exam: ExamSummary, subject: CourseSubject): string => {
  const nouns = courseNouns(subject);
  const words = countNoun(exam.entryCount, nouns.singular, nouns.plural);
  return exam.lastRound === null
    ? `${words} · noch keine Runde abgeschlossen`
    : `${words} · letzte Runde ${scoreText(exam.lastRound)}`;
};

// A test's row ends in the share its last round had right, the one number
// a test is opened for.
const ExamRows = ({ exams, subject, renderExamLink }: ExamRowsProps) => (
  <ul className={rowListClass}>
    {exams.map((exam) => (
      <li
        className={`${linkedRowClass} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 py-3.5`}
        key={exam.id}
      >
        <div className="flex flex-col gap-0.5">
          {renderExamLink(exam)}
          <span className="text-muted-foreground">
            {summary(exam, subject)}
          </span>
        </div>
        {exam.lastRound === null ? null : (
          <span className="font-display text-[1.375rem] tabular-nums sm:text-2xl">
            {scorePercent(exam.lastRound)} %
          </span>
        )}
      </li>
    ))}
  </ul>
);

// The first tests in the store's order stay in view; the older ones are
// rarely opened, so they fold away.
const shownExams = 3;

type ExamSectionProps = ExamRowsProps & {
  readonly newExamAction: ReactNode;
};

// The course's tests in the store's order. Without a test the section is a
// few quiet lines, since most of the time none is due.
export const ExamSection = ({
  exams,
  subject,
  renderExamLink,
  newExamAction,
}: ExamSectionProps) => {
  const headingId = useId();
  const folded = exams.slice(shownExams);
  return (
    <section
      aria-labelledby={headingId}
      className={`flex flex-col gap-1.5 ${bodyTextClass}`}
    >
      <div className="flex items-center justify-between gap-4">
        <h2 className={sectionHeadingClass} id={headingId}>
          Tests
        </h2>
        {newExamAction}
      </div>
      {exams.length === 0 ? (
        <p className={sectionTextClass}>
          {`Lege einen Test an, sobald du weißt, welche ${courseNouns(subject).plural} drankommen. Dann fragst du sie in Runden ab und siehst, wie gut du vorbereitet bist.`}
        </p>
      ) : (
        <ExamRows
          exams={exams.slice(0, shownExams)}
          renderExamLink={renderExamLink}
          subject={subject}
        />
      )}
      {folded.length === 0 ? null : (
        <details>
          <summary className="min-h-11 w-fit cursor-pointer py-2.5 text-muted-foreground focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-3">
            {countNoun(folded.length, 'weiterer Test', 'weitere Tests')}
          </summary>
          <ExamRows
            exams={folded}
            renderExamLink={renderExamLink}
            subject={subject}
          />
        </details>
      )}
    </section>
  );
};
