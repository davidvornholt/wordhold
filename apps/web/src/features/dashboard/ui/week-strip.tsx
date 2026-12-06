import { countNoun } from '../../../shared/format/count';
import type { PracticeDay } from '../schemas/dashboard-models';

// Indexed by Date.getDay(): Sunday first.
const weekdayLabels = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'] as const;

const streakLabel = (streak: number): string =>
  streak === 0
    ? 'Noch keine Serie'
    : `${countNoun(streak, 'Tag', 'Tage')} in Folge`;

const dayClass = (day: PracticeDay, today: boolean): string => {
  const rule = day.practiced
    ? 'border-foreground'
    : 'border-transparent text-muted-foreground';
  return today ? `${rule} font-extrabold` : rule;
};

type WeekStripProps = {
  // Oldest first, today last.
  readonly week: ReadonlyArray<PracticeDay>;
  readonly streak: number;
  // What was practised today, said beside the streak.
  readonly detail?: string | null;
};

// The last seven days as their weekday letters. A day with at least one
// answer stands on a rule, and today is set heavier. The visually hidden
// text names each day and its state.
export const WeekStrip = ({ week, streak, detail = null }: WeekStripProps) => (
  <div className="flex flex-col gap-1 text-[0.9375rem] sm:items-end sm:text-right">
    <p className="text-muted-foreground">
      <b className="font-[650] text-foreground">{streakLabel(streak)}</b>
      {detail === null ? null : (
        <>
          <span className="max-sm:hidden"> · </span>
          <span className="max-sm:block">{detail}</span>
        </>
      )}
    </p>
    <ol
      aria-label="Die letzten sieben Tage"
      className="flex gap-2 font-semibold text-[0.8125rem]"
    >
      {week.map((day, index) => {
        const today = index === week.length - 1;
        const label = weekdayLabels[day.weekday] ?? '';
        const description = `${today ? 'Heute' : label}: ${
          day.practiced ? 'geübt' : 'nicht geübt'
        }`;
        return (
          <li
            className={`border-b-(length:--rule-thin) min-w-5 pb-0.5 text-center ${dayClass(day, today)}`}
            key={day.day}
          >
            <span aria-hidden="true">{label}</span>
            <span className="sr-only">{description}</span>
          </li>
        );
      })}
    </ol>
  </div>
);
