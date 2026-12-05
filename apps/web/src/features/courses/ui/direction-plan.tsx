import { type ReactNode, useId } from 'react';
import { formatLearningDateInline } from '../../../shared/dates/learning-date';
import { useOwnerTimeZone } from '../../../shared/dates/owner-time-zone';
import {
  type CourseSubject,
  directionLabel,
  isRelationDirection,
} from '../../../shared/directions';
import { countNoun } from '../../../shared/format/count';
import type { ActionVariant } from '../../../shared/ui/action-styles';
import { BesideKey } from '../../../shared/ui/key-label';
import {
  actionRowClass,
  bodyTextClass,
  rowListClass,
  rowNameClass,
  sectionHeadingClass,
  sectionTextClass,
} from '../../../shared/ui/page-styles';
import {
  type DirectionProgress,
  type RecommendedAction,
  recommendedAction,
  type WordProgress,
} from '../schemas/course-units';

type DirectionPlanProps = {
  // A unit's words, or the words that live directly in a book.
  readonly progress: WordProgress;
  readonly subject: CourseSubject;
  // The page's floor, which lies between its key and the plan.
  readonly floor: ReactNode;
  // The key is labelled without its direction, which stands beside it.
  readonly renderLearnAction: (
    progress: DirectionProgress,
    variant: ActionVariant,
  ) => ReactNode;
  readonly renderScheduledAction: (
    progress: DirectionProgress,
    variant: ActionVariant,
  ) => ReactNode;
};

const isRecommended = (
  recommendation: RecommendedAction | null,
  kind: RecommendedAction['kind'],
  progress: DirectionProgress,
): boolean =>
  recommendation?.kind === kind &&
  recommendation.direction === progress.direction;

const practiceStatus = (
  progress: DirectionProgress,
  timeZone: string,
): string | null => {
  if (progress.due > 0) {
    return `Üben: ${countNoun(progress.due, 'Wiederholung', 'Wiederholungen')} offen`;
  }
  if (progress.firstReviews > 0) {
    return `Üben: ${countNoun(progress.firstReviews, 'Karte', 'Karten')} zum ersten Mal`;
  }
  if (progress.nextDueAt !== null) {
    return `Üben: nächster Termin ${formatLearningDateInline(progress.nextDueAt, timeZone)}`;
  }
  if (progress.introduced === 0) {
    return null;
  }
  return progress.unintroduced > 0
    ? 'Üben: nichts offen'
    : 'Üben: für jetzt geschafft';
};

type DirectionRowProps = {
  readonly progress: DirectionProgress;
  readonly label: string;
  readonly status: string | null;
  // Learning this direction, where that is not the page's key already.
  readonly action: ReactNode | null;
};

// One direction as a line of the plan: its name, how much of it is learned
// and what practising it has open. A translation direction counts what has
// been learned. Synonyms and antonyms are not learned on their own, so
// theirs counts what their learned words have brought into the plan.
const DirectionRow = ({
  progress,
  label,
  status,
  action,
}: DirectionRowProps) => (
  <li className="grid gap-x-8 py-3.5 sm:min-h-17 sm:grid-cols-[minmax(0,4fr)_minmax(0,4fr)_minmax(0,7fr)] sm:items-center sm:py-2">
    <h3 className={rowNameClass}>{label}</h3>
    <p>
      <b className="font-[650]">{progress.introduced}</b> von {progress.total}{' '}
      {isRelationDirection(progress.direction)
        ? 'im Lernplan'
        : 'kennengelernt'}
    </p>
    <div className="flex flex-wrap items-center gap-x-6 text-muted-foreground">
      {status === null ? null : <p>{status}</p>}
      {action === null ? null : <div className="text-foreground">{action}</div>}
    </div>
  </li>
);

// The recommended step leads the page like the course page's own key, with
// its direction beside it; the plan below says where it comes from.
export const DirectionPlan = ({
  progress: words,
  subject,
  floor,
  renderLearnAction,
  renderScheduledAction,
}: DirectionPlanProps) => {
  const headingId = useId();
  const timeZone = useOwnerTimeZone();
  const recommendation = recommendedAction(words);
  const recommendedProgress = words.directions.find(
    (progress) => progress.direction === recommendation?.direction,
  );
  let leadingAction: ReactNode = null;
  if (recommendation !== null && recommendedProgress !== undefined) {
    leadingAction =
      recommendation.kind === 'learn'
        ? renderLearnAction(recommendedProgress, 'primary')
        : renderScheduledAction(recommendedProgress, 'primary');
  }
  return (
    <>
      {leadingAction === null || recommendedProgress === undefined ? null : (
        <div className={actionRowClass}>
          {leadingAction}
          <BesideKey>
            {directionLabel(recommendedProgress.direction, subject)}
          </BesideKey>
        </div>
      )}
      {floor}
      <section
        aria-labelledby={headingId}
        className={`flex flex-col gap-3 ${bodyTextClass}`}
      >
        <div className="flex flex-col gap-1">
          <h2 className={sectionHeadingClass} id={headingId}>
            Lernstand nach Richtung
          </h2>
          <p className={sectionTextClass}>
            Jede Richtung wird einzeln kennengelernt und geübt.
            {words.directions.some((progress) =>
              isRelationDirection(progress.direction),
            )
              ? ' Synonyme und Gegenteile werden ohne eigenes Kennenlernen abgefragt, sobald ihre Vokabel kennengelernt ist.'
              : ''}
          </p>
        </div>
        <ul className={rowListClass}>
          {words.directions.map((progress) => {
            const hasInlineAction =
              !isRelationDirection(progress.direction) &&
              progress.unintroduced > 0 &&
              !isRecommended(recommendation, 'learn', progress);
            return (
              <DirectionRow
                action={
                  hasInlineAction ? renderLearnAction(progress, 'quiet') : null
                }
                key={progress.direction}
                label={directionLabel(progress.direction, subject)}
                progress={progress}
                status={practiceStatus(progress, timeZone)}
              />
            );
          })}
        </ul>
      </section>
    </>
  );
};
