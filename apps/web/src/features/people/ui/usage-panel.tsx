import { useId } from 'react';
import { countNoun } from '../../../shared/format/count';
import { fieldClass } from '../../../shared/ui/field-styles';
import { Figure } from '../../../shared/ui/figure';
import { ruledListClass } from '../../../shared/ui/surface-styles';
import {
  costsPerPerson,
  formatUsd,
  operationLabel,
  type PersonCosts,
} from '../schemas/people-labels';
import {
  type UsagePeriod,
  type UsageRow,
  usagePeriods,
} from '../schemas/people-models';

type UsagePanelProps = {
  readonly rows: ReadonlyArray<UsageRow>;
  readonly period: UsagePeriod;
  readonly onPeriodChange: (period: UsagePeriod) => void;
};

const textClass = 'text-base sm:text-[1.0625rem]';

const personKey = (row: UsageRow): string => row.userId ?? 'deleted';

// What is known about a kind of request besides its cost: the model, how
// many there were, and how many of them failed or have no known cost.
const requestNote = (row: UsageRow): string =>
  [
    row.model,
    countNoun(row.requests, 'Anfrage', 'Anfragen'),
    row.failed === 0 ? null : `${row.failed} fehlgeschlagen oder offen`,
    row.unknownCost === 0 ? null : `${row.unknownCost} ohne bekannte Kosten`,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');

type PersonUsageProps = {
  readonly person: PersonCosts;
  readonly rows: ReadonlyArray<UsageRow>;
};

// One person's costs: the sum beside the name, and under it what the
// requests were for, each with its own cost.
const PersonUsage = ({ person, rows }: PersonUsageProps) => (
  <li className="flex flex-col gap-1 py-4">
    <div className="flex items-baseline justify-between gap-x-6">
      <h3 className="font-[650] text-lg">{person.name}</h3>
      <p className="font-[650] text-lg tabular-nums">
        {formatUsd(person.estimatedUsd)}
      </p>
    </div>
    <ul className="flex flex-col">
      {rows.map((row) => (
        <li
          className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 py-1.5 ${textClass}`}
          key={`${row.operation}-${row.provider}-${row.model}`}
        >
          <span>{operationLabel(row.operation)}</span>
          <span className="tabular-nums">{formatUsd(row.estimatedUsd)}</span>
          <span className="col-span-full text-muted-foreground text-sm">
            {requestNote(row)}
          </span>
        </li>
      ))}
    </ul>
  </li>
);

// What the AI behind the app has cost in a period: the sum as a figure,
// then who it was spent for and on what.
export const UsagePanel = ({
  rows,
  period,
  onPeriodChange,
}: UsagePanelProps) => {
  const id = useId();
  const people = costsPerPerson(rows);
  const total = people.reduce((sum, person) => sum + person.estimatedUsd, 0);
  const requests = people.reduce((sum, person) => sum + person.requests, 0);
  const unknown = people.reduce((sum, person) => sum + person.unknownCost, 0);

  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="flex max-w-[56rem] flex-col gap-6 pt-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <h2
          className="font-display text-[1.375rem] sm:text-2xl"
          id={`${id}-heading`}
        >
          KI-Kosten
        </h2>
        <div className="flex flex-col gap-1">
          <label className="eyebrow" htmlFor={`${id}-period`}>
            Zeitraum
          </label>
          {/* As wide as its list, so the list hangs flush under it and the
              field keeps its width whichever period is chosen. */}
          <select
            className={`${fieldClass} min-w-48`}
            id={`${id}-period`}
            onChange={(event) => {
              const next = usagePeriods.find(
                (days) => String(days) === event.target.value,
              );
              if (next !== undefined) {
                onPeriodChange(next);
              }
            }}
            value={period}
          >
            {usagePeriods.map((days) => (
              <option key={days} value={days}>
                Letzte {days} Tage
              </option>
            ))}
          </select>
        </div>
      </div>
      {/* The period is part of the key, so the figures stand anew when it
          changes. */}
      <dl className="flex flex-wrap gap-x-12 gap-y-6" key={period}>
        <Figure
          label="Geschätzte Kosten"
          position={0}
          value={formatUsd(total)}
        />
        <Figure label="Anfragen" position={1} value={String(requests)} />
        {unknown === 0 ? null : (
          <Figure
            label="Anfragen ohne bekannte Kosten"
            position={2}
            value={String(unknown)}
          />
        )}
      </dl>
      <p className={`max-w-prose text-muted-foreground ${textClass}`}>
        Die Schätzung rechnet die gemeldete Nutzung mit den Preisen zum
        Zeitpunkt der Anfrage. Maßgeblich sind die Rechnungen von Anthropic und
        AWS. Ohne gemeldete Nutzung bleiben die Kosten unbekannt statt null.
      </p>
      {rows.length === 0 ? (
        <p className={`text-muted-foreground ${textClass}`}>
          In diesem Zeitraum gab es keine KI-Anfragen.
        </p>
      ) : (
        <ul className={ruledListClass}>
          {people.map((person) => (
            <PersonUsage
              key={person.key}
              person={person}
              rows={rows.filter((row) => personKey(row) === person.key)}
            />
          ))}
        </ul>
      )}
    </section>
  );
};
