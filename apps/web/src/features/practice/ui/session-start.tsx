import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { countNoun } from '../../../shared/format/count';
import {
  rememberPreference,
  useRememberedPreference,
} from '../../../shared/ui/remembered-preference';
import { RadioButton } from '../../../shared/ui/selection-controls';
import type { SessionDirection } from '../schemas/session-request';
import type { SessionOption } from '../services/session-options';

type SessionStartProps = {
  readonly options: ReadonlyArray<SessionOption>;
  readonly itemNoun: { readonly singular: string; readonly plural: string };
  // Scoped per course AND per mode, so the direction remembered for scheduled
  // practice never silently preselects a direction in free study.
  readonly preferenceKey: string;
  readonly renderStartAction: (
    option: SessionOption,
    rememberDirection: () => void,
  ) => ReactNode;
  // What else is worth knowing before the start, as asides under the key.
  readonly notes?: ReactNode;
};

const optionStatus = (
  option: SessionOption,
  itemNoun: SessionStartProps['itemNoun'],
): string => {
  if (option.availability === 'needs_two_directions') {
    return 'Nur eine Richtung hat Karten';
  }
  if (option.availability === 'no_cards') {
    return `Keine ${itemNoun.plural} bereit`;
  }
  return countNoun(option.cards, itemNoun.singular, itemNoun.plural);
};

export const SessionStart = ({
  options,
  itemNoun,
  preferenceKey,
  renderStartAction,
  notes,
}: SessionStartProps) => {
  const legendRef = useRef<HTMLLegendElement>(null);
  useEffect(() => {
    const focusTask = globalThis.setTimeout(() => legendRef.current?.focus());
    return () => globalThis.clearTimeout(focusTask);
  }, []);
  const storageKey = `wordhold-practice-direction-${preferenceKey}`;
  const remembered = useRememberedPreference(storageKey);
  // A remembered direction that has no cards right now would start an empty
  // sitting, so it falls back to an explicit choice.
  const rememberedDirection = options.some(
    (candidate) =>
      candidate.value === remembered && candidate.availability === 'available',
  )
    ? (remembered as SessionDirection)
    : null;
  const [chosen, setChosen] = useState<SessionDirection | null>(null);
  const selected = chosen ?? rememberedDirection;
  const selectedOption = options.find(
    (candidate) =>
      candidate.value === selected && candidate.availability === 'available',
  );
  return (
    <section className="flex max-w-[46rem] flex-col gap-7 sm:gap-9">
      <fieldset>
        {/* The legend is focused as the step that appeared, not as a
            control, so it shows no focus ring (see ManagedHeading). */}
        <legend
          className="font-display text-[1.75rem] outline-none sm:text-[2.5rem]"
          ref={legendRef}
          tabIndex={-1}
        >
          Welche Richtung?
        </legend>
        {/* A row's fill reaches a little past the column on both sides; its
            hairline keeps to the column, flush with the rule above. */}
        <div className="rule-top mt-5 flex flex-col sm:mt-7">
          {options.map((candidate) => (
            <label
              className={`relative -mx-2 grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1 px-2 py-4 after:absolute after:inset-x-2 after:bottom-0 after:border-border after:border-b sm:grid-cols-[auto_minmax(0,1fr)_auto] ${
                candidate.availability === 'available'
                  ? 'cursor-pointer hover:bg-muted has-checked:bg-muted'
                  : 'opacity-50'
              }`}
              htmlFor={`practice-direction-${candidate.value}`}
              key={candidate.value}
            >
              <RadioButton
                checked={selected === candidate.value}
                className="translate-y-0.5 self-start sm:translate-y-1"
                disabled={candidate.availability !== 'available'}
                id={`practice-direction-${candidate.value}`}
                name="practice-direction"
                onChange={() => setChosen(candidate.value)}
              />
              <span className="font-[650] text-lg sm:text-xl">
                {candidate.label}
              </span>
              <span className="col-start-2 tabular-nums sm:col-start-3">
                {optionStatus(candidate, itemNoun)}
              </span>
              <span className="col-start-2 text-muted-foreground sm:row-start-2">
                {candidate.description}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {/* The row is as tall as the key, so what is under it keeps its place
          when the key takes the hint's. */}
      <div className="flex min-h-12 flex-wrap items-center gap-x-7 gap-y-2">
        {selectedOption === undefined ? (
          <p className="text-muted-foreground">
            Wähle eine Richtung, um den Umfang vor dem Start zu sehen.
          </p>
        ) : (
          renderStartAction(selectedOption, () =>
            rememberPreference(storageKey, selectedOption.value),
          )
        )}
      </div>
      {notes === undefined ? null : (
        <div className="flex flex-col gap-5">{notes}</div>
      )}
    </section>
  );
};
