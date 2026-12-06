import { type ReactNode, useId } from 'react';
import { useOwnerTimeZone } from '../../../shared/dates/owner-time-zone';
import { formatShortDate } from '../../../shared/dates/zoned-format';
import { type CourseSubject, directionLabel } from '../../../shared/directions';
import { dropInTurn } from '../../../shared/letters/entrance';
import { StandingWord } from '../../../shared/letters/standing-word';
import {
  cardPrompt,
  foreignPromptLanguage,
} from '../../../shared/practice/card-texts';
import {
  rowListClass,
  sectionHeadingClass,
  sectionTextClass,
} from '../../../shared/ui/page-styles';
import type {
  ExamReadiness,
  MissedCard,
  RoundScore,
} from '../schemas/exam-models';
import { roundStatus } from './exam-figures';

// A prompt up to this long stands in single letters. A longer one is a
// phrase or a definition, which is set as text so it can wrap.
const STANDS_UP_TO = 24;

const MissedPrompt = ({
  card,
  subject,
  position,
}: {
  readonly card: MissedCard;
  readonly subject: CourseSubject;
  readonly position: number;
}) => {
  const prompt = cardPrompt(card);
  const lang = foreignPromptLanguage(card.direction, subject.targetLanguage);
  return (
    <li className="flex min-w-0 flex-col items-start">
      {[...prompt].length > STANDS_UP_TO ? (
        <span
          className="wrap-break-word line-clamp-3 max-w-[30ch] font-word text-[1.375rem] leading-[1.15]"
          lang={lang}
        >
          {prompt}
        </span>
      ) : (
        <span className="shelf inline-flex items-end ps-[0.03em] pe-[0.1em] text-[1.875rem] sm:text-[2.5rem]">
          <StandingWord
            entrance={dropInTurn(position)}
            hold="shaky"
            lang={lang}
            text={prompt}
          />
        </span>
      )}
      <span className="mt-2 text-muted-foreground text-sm sm:text-[0.9375rem]">
        {directionLabel(card.direction, subject)}
      </span>
    </li>
  );
};

type MissedCardsProps = {
  readonly readiness: ExamReadiness;
  readonly subject: CourseSubject;
  readonly practiceAction: ReactNode;
};

// Only what each card asks, so practising them right after is still a
// question and not a reread of the answers. A missed word does not hold
// yet, so it stands loosely.
export const MissedCards = ({
  readiness,
  subject,
  practiceAction,
}: MissedCardsProps) => {
  const headingId = useId();
  if (readiness.lastRound === null) {
    return null;
  }
  return (
    <section className="flex flex-col gap-5">
      <h2 className={sectionHeadingClass} id={headingId}>
        In der letzten Runde falsch
      </h2>
      {readiness.missed.length === 0 ? (
        <p>Keine Karte – in der letzten Runde war alles richtig.</p>
      ) : (
        <>
          <ul
            aria-labelledby={headingId}
            className="flex flex-wrap items-start gap-x-12 gap-y-7"
          >
            {readiness.missed.map((card, position) => (
              <MissedPrompt
                card={card}
                key={card.cardId}
                position={position}
                subject={subject}
              />
            ))}
          </ul>
          {practiceAction}
        </>
      )}
    </section>
  );
};

// Every round of the test, the newest first, with what a round is.
export const RoundHistory = ({
  rounds,
  openRoundId,
}: {
  readonly rounds: ReadonlyArray<RoundScore>;
  readonly openRoundId: string | null;
}) => {
  const timeZone = useOwnerTimeZone();
  return (
    <section className="flex flex-col gap-3">
      <h2 className={sectionHeadingClass}>Runden</h2>
      <p className={sectionTextClass}>
        Eine Runde fragt alle Karten des Tests in zufälliger Reihenfolge ab.
        Gezählt wird jeweils die erste Antwort. Eine richtige Antwort vor ihrem
        Termin verschiebt den Lernplan nicht; eine falsche wird früher wieder
        eingeplant.
      </p>
      {rounds.length === 0 ? null : (
        <ol className={rowListClass}>
          {rounds.map((round) => (
            <li
              className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-baseline gap-x-6 py-3"
              key={round.id}
            >
              <span className="font-[650] tabular-nums">
                {formatShortDate(round.startedAt, timeZone)}
              </span>
              <span>{roundStatus(round, round.id === openRoundId)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};
