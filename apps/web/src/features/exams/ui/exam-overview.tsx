import type { ReactNode } from 'react';
import {
  type CourseSubject,
  courseNouns,
  directionLabel,
  isRelationDirection,
} from '../../../shared/directions';
import { countNoun } from '../../../shared/format/count';
import { Callout } from '../../../shared/ui/callout';
import { LetterFloor } from '../../../shared/ui/letter-floor';
import {
  bodyTextClass,
  pageSummaryClass,
  sectionHeadingClass,
} from '../../../shared/ui/page-styles';
import type { ExamDetail } from '../schemas/exam-models';
import { MissedCards, RoundHistory } from './exam-readiness';
import { ExamStanding } from './exam-standing';

type ExamOverviewProps = {
  readonly exam: ExamDetail;
  readonly subject: CourseSubject;
  // The page's key with what stands beside it: it starts or continues a
  // round, or learns the test's cards while there is nothing to ask. Null
  // when neither is possible.
  readonly keyAction: ReactNode | null;
  // Learns the cards a round leaves out, as a link beside the notice about
  // them; null when the learning pass has none of them or it is the key.
  readonly learnAction: ReactNode | null;
  readonly practiceMissedAction: ReactNode;
};

// Synonyms and antonyms are named once, as one switch turns them on.
const directionsText = (exam: ExamDetail, subject: CourseSubject): string => {
  const translations = exam.directions
    .filter((direction) => !isRelationDirection(direction))
    .map((direction) => directionLabel(direction, subject));
  const relations = exam.directions.some(isRelationDirection)
    ? ['Synonyme und Gegenteile']
    : [];
  return [...translations, ...relations].join(', ');
};

const examSummary = (exam: ExamDetail, subject: CourseSubject): string => {
  const nouns = courseNouns(subject);
  return [
    countNoun(exam.entryCount, nouns.singular, nouns.plural),
    directionsText(exam, subject),
    `${countNoun(exam.cards.learned, 'Karte', 'Karten')} je Runde`,
  ].join(' · ');
};

const switchedOffText = (count: number): string =>
  `${countNoun(count, 'Karte', 'Karten')} davon ${count === 1 ? 'gehört' : 'gehören'} zu einer Richtung, die in den Einstellungen ausgeschaltet ist. Du lernst sie erst kennen, wenn du diese Richtung dort einschaltest.`;

const unlearnedText = (cards: ExamDetail['cards']): string =>
  [
    `${countNoun(cards.unlearned, 'Karte', 'Karten')} dieses Tests hast du noch nicht kennengelernt.`,
    cards.switchedOff === 0 ? null : switchedOffText(cards.switchedOff),
    'Eine Runde fragt nur Karten ab, die du schon kennengelernt hast.',
  ]
    .filter((sentence): sentence is string => sentence !== null)
    .join(' ');

// A test's page: the key that starts a round, then the floor, on which the
// cards lie that no round asks yet, then how the rounds went.
export const ExamOverview = ({
  exam,
  subject,
  keyAction,
  learnAction,
  practiceMissedAction,
}: ExamOverviewProps) => (
  <>
    <p className={pageSummaryClass}>{examSummary(exam, subject)}</p>
    {keyAction}
    <LetterFloor
      language={subject.targetLanguage}
      loose={exam.cards.unlearned}
      name={exam.id}
    />
    <div className={`flex flex-col gap-11 ${bodyTextClass}`}>
      {exam.cards.unlearned === 0 ? null : (
        <Callout className="max-w-[62ch]" tone="neutral">
          <p>{unlearnedText(exam.cards)}</p>
          {learnAction}
        </Callout>
      )}
      <section className="flex flex-col gap-3">
        <h2 className={sectionHeadingClass}>Stand</h2>
        <ExamStanding readiness={exam.readiness} rounds={exam.rounds} />
      </section>
      <div className="grid gap-x-16 gap-y-11 lg:grid-cols-2">
        <MissedCards
          practiceAction={practiceMissedAction}
          readiness={exam.readiness}
          subject={subject}
        />
        <RoundHistory
          openRoundId={exam.openRound?.id ?? null}
          rounds={exam.rounds}
        />
      </div>
    </div>
  </>
);
