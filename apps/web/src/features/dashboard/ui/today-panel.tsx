import type { ReactNode, RefObject } from 'react';
import { formatLearningDateInline } from '../../../shared/dates/learning-date';
import { useOwnerTimeZone } from '../../../shared/dates/owner-time-zone';
import { countNoun } from '../../../shared/format/count';
import { dropInTurn } from '../../../shared/letters/entrance';
import { StandingWord } from '../../../shared/letters/standing-word';
import { WordFit } from '../../../shared/letters/word-fit';
import type { PracticeDay } from '../schemas/dashboard-models';
import { WeekStrip } from './week-strip';

type TodayPanelProps = {
  readonly ready: number;
  readonly reviewsToday: number;
  readonly cardsToday: number;
  readonly nextDueAt: Date | null;
  readonly week: ReadonlyArray<PracticeDay>;
  readonly streak: number;
  // The one primary action of the page, or null when nothing is ready.
  readonly action: ReactNode | null;
  // The page title, which takes focus when the section that had it is gone,
  // such as the open imports after the last one is discarded.
  readonly headingRef: RefObject<HTMLHeadingElement | null>;
  // No word stands below the title, so on a day with nothing ready the
  // title itself stands there.
  readonly standsAlone: boolean;
};

const headingFocusClass =
  'focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-3';

const titleOf = (ready: number, nextDueAt: Date | null): string => {
  if (ready > 0) {
    return `${countNoun(ready, 'Karte', 'Karten')} bereit`;
  }
  return nextDueAt === null
    ? 'Noch nichts zu wiederholen'
    : 'Alles für heute wiederholt';
};

const practisedLine = (
  reviewsToday: number,
  cardsToday: number,
): string | null =>
  reviewsToday === 0
    ? null
    : `Heute ${countNoun(cardsToday, 'Karte', 'Karten')} geübt, ${countNoun(
        reviewsToday,
        'Antwort',
        'Antworten',
      )}`;

type StandingTitleProps = {
  readonly text: string;
  readonly headingRef: RefObject<HTMLHeadingElement | null>;
};

// The title set from standing letters that hold: nothing is left to do, so
// every word of it stands firm. Each word stands on its own piece of the
// rule, and the pieces of one line join.
const StandingTitle = ({ text, headingRef }: StandingTitleProps) => {
  const words = text.split(' ').map((word, position) => ({
    id: `${position}:${word}`,
    position,
    text: word,
  }));
  return (
    <div className="@container mt-8 sm:mt-9">
      <WordFit
        className="[--word-max:3.25rem] sm:[--word-max:min(7.75rem,15.5svh)]"
        fit="each"
        words={words.map((word) => ({ text: word.text, hold: 'held' }))}
      >
        <h1
          className={`flex flex-wrap items-end gap-y-[0.5em] ${headingFocusClass}`}
          ref={headingRef}
          tabIndex={-1}
        >
          <span className="sr-only">{text}</span>
          {words.map((word) => (
            <span
              aria-hidden="true"
              className="shelf inline-flex items-end pe-[0.24em] not-last:[--tail-ends:0] last:pe-[0.1em]"
              key={word.id}
            >
              <StandingWord
                entrance={dropInTurn(word.position)}
                hold="held"
                silent={true}
                text={word.text}
              />
            </span>
          ))}
        </h1>
      </WordFit>
    </div>
  );
};

// The page opens with today's state as its title: how many cards are ready
// and the one action that starts them, beside the last seven days.
export const TodayPanel = ({
  ready,
  reviewsToday,
  cardsToday,
  nextDueAt,
  week,
  streak,
  action,
  headingRef,
  standsAlone,
}: TodayPanelProps) => {
  const timeZone = useOwnerTimeZone();
  const title = titleOf(ready, nextDueAt);
  const stands = ready === 0 && standsAlone;
  return (
    <section className="flex flex-col pt-4.5 sm:pt-6.5">
      <div className="flex flex-wrap items-center gap-x-6.5 gap-y-3">
        {stands ? null : (
          <h1
            className={`w-full font-display text-[1.625rem] sm:w-auto sm:text-3xl ${headingFocusClass}`}
            ref={headingRef}
            tabIndex={-1}
          >
            {title}
          </h1>
        )}
        {action}
        {ready === 0 && nextDueAt !== null ? (
          <p className="text-muted-foreground">
            Nächster Termin {formatLearningDateInline(nextDueAt, timeZone)}
          </p>
        ) : null}
        <div className="w-full sm:ml-auto sm:w-auto">
          <WeekStrip
            detail={practisedLine(reviewsToday, cardsToday)}
            streak={streak}
            week={week}
          />
        </div>
      </div>
      {stands ? <StandingTitle headingRef={headingRef} text={title} /> : null}
    </section>
  );
};
