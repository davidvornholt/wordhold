import { useOwnerTimeZone } from '../../../shared/dates/owner-time-zone';
import {
  formatShortDate,
  zonedDateFormat,
} from '../../../shared/dates/zoned-format';
import { Figure } from '../../../shared/ui/figure';
import { sectionTextClass } from '../../../shared/ui/page-styles';
import type { ExamReadiness, RoundScore } from '../schemas/exam-models';
import {
  completedRounds,
  roundParts,
  scorePercent,
  scoreText,
  trendText,
} from './exam-figures';

const dayAndMonth = zonedDateFormat({ day: 'numeric', month: 'numeric' });

// Each finished round as a column standing on a rule, its share right
// written on top. The first and the last column carry their dates, and the
// list of rounds has the same numbers as text.
const RoundColumns = ({
  rounds,
}: {
  readonly rounds: ReadonlyArray<RoundScore>;
}) => {
  const format = dayAndMonth(useOwnerTimeZone());
  const columns = rounds.map((round) => ({
    id: round.id,
    percent: scorePercent(round),
    date: format.format(round.startedAt),
  }));
  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="eyebrow">Richtig je Runde in Prozent</figcaption>
      <div
        aria-label={`Richtig je Runde: ${columns.map((column) => `${column.date} ${column.percent} %`).join(', ')}`}
        className="w-fit max-w-full"
        role="img"
      >
        <div aria-hidden={true} className="rule flex h-40 items-end gap-2 pt-7">
          {columns.map((column) => (
            <div
              className="flex h-full w-12 min-w-0 shrink flex-col justify-end gap-1.5"
              key={column.id}
            >
              <span className="text-center font-[650] text-sm tabular-nums leading-none">
                {column.percent}
              </span>
              <div
                className="shrink-0 bg-foreground"
                // biome-ignore lint/nursery/noInlineStyles: The column's height is data, not a design token.
                style={{ height: `${column.percent}%` }}
              />
            </div>
          ))}
        </div>
        <div
          aria-hidden={true}
          className="mt-2 flex justify-between gap-2 text-muted-foreground text-sm tabular-nums"
        >
          <span>{columns.at(0)?.date}</span>
          <span>{columns.at(-1)?.date}</span>
        </div>
      </div>
    </figure>
  );
};

// The numbers only. Whether that is enough for the test is the learner's
// call, so Wordhold gives no verdict.
export const ExamStanding = ({
  readiness,
  rounds,
}: {
  readonly readiness: ExamReadiness;
  readonly rounds: ReadonlyArray<RoundScore>;
}) => {
  const timeZone = useOwnerTimeZone();
  const { lastRound, previousRound, rightTwice } = readiness;
  if (lastRound === null) {
    return (
      <p className={sectionTextClass}>
        Sobald du eine Runde abgeschlossen hast, steht hier, wie viele Karten du
        richtig hattest.
      </p>
    );
  }
  const charted = completedRounds(rounds);
  return (
    <>
      <div className="mt-2 grid gap-x-20 gap-y-9 lg:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <dl className="flex flex-wrap gap-x-11 gap-y-6">
            <Figure
              label={`Letzte Runde, ${formatShortDate(lastRound.startedAt, timeZone)}`}
              position={0}
              value={`${scorePercent(lastRound)} %`}
            />
            {roundParts(lastRound, rightTwice).map((part, index) => (
              <Figure
                key={part.kind}
                label={part.label}
                position={index + 1}
                value={String(part.count)}
              />
            ))}
          </dl>
          <p>
            {previousRound === null
              ? scoreText(lastRound)
              : `${scoreText(lastRound)} · ${trendText(lastRound, previousRound)}`}
          </p>
        </div>
        {charted.length < 2 ? null : <RoundColumns rounds={charted} />}
      </div>
      {previousRound === null ? (
        <p className={sectionTextClass}>
          Nach einer zweiten abgeschlossenen Runde siehst du hier auch, wie sich
          dein Ergebnis entwickelt und welche Karten du zweimal hintereinander
          richtig hattest.
        </p>
      ) : null}
    </>
  );
};
