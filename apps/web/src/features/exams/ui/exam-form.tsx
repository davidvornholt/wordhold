import {
  type AnswerDirection,
  answerDirections,
  relationDirections,
  translationDirections,
} from '@wordhold/db/schema/directions';
import { type ReactNode, type SubmitEvent, useId, useState } from 'react';
import {
  type CourseSubject,
  courseNouns,
  directionLabel,
  isListCourse,
} from '../../../shared/directions';
import { createSubmissionIds } from '../../../shared/forms/submission-ids';
import { Button } from '../../../shared/ui/button';
import { Callout } from '../../../shared/ui/callout';
import { faultClass } from '../../../shared/ui/fault-styles';
import { entryWordLineClass } from '../../../shared/ui/field-styles';
import { actionRowClass, bodyTextClass } from '../../../shared/ui/page-styles';
import { Checkbox } from '../../../shared/ui/selection-controls';
import { maximumExamNameLength } from '../schemas/exam-models';
import {
  failureText,
  type PickableEntry,
  unlearnableDirections,
} from './exam-figures';
import { ExamWordPicker } from './exam-word-picker';

export type ExamDraft = {
  readonly name: string;
  readonly directions: ReadonlyArray<AnswerDirection>;
  readonly entryIds: ReadonlyArray<string>;
};

type ExamFormProps = {
  readonly subject: CourseSubject;
  // The directions the course itself learns, to say when the test asks one
  // whose cards the learning pass leaves out.
  readonly courseDirections: ReadonlyArray<AnswerDirection>;
  readonly entries: ReadonlyArray<PickableEntry>;
  readonly initial: ExamDraft;
  readonly submitLabel: string;
  readonly cancelControl: ReactNode;
  // Only a create needs the ID.
  readonly save: (draft: ExamDraft, submissionId: string) => Promise<void>;
};

const draftProblem = (
  draft: ExamDraft,
  subject: CourseSubject,
): string | null => {
  if (draft.name.trim().length === 0) {
    return 'Gib dem Test einen Namen.';
  }
  if (draft.directions.length === 0) {
    return 'Wähle mindestens eine Richtung.';
  }
  if (draft.entryIds.length === 0) {
    const noun = courseNouns(subject).singular;
    return subject.kind === 'language'
      ? `Wähle mindestens eine ${noun} aus.`
      : `Wähle mindestens einen ${noun} aus.`;
  }
  return null;
};

// A test names the words it covers and the directions it asks them in. A
// subject or collection asks its one direction. Where there is room, the
// name, the directions and the key stand beside the words, so the key stays
// in view however many units there are to pick from. The fields keep their
// order for the keyboard: name, directions, words, key.
export const ExamForm = ({
  subject,
  courseDirections,
  entries,
  initial,
  submitLabel,
  cancelControl,
  save,
}: ExamFormProps) => {
  const nameId = useId();
  const [name, setName] = useState(initial.name);
  const [directions, setDirections] = useState(initial.directions);
  const [selected, setSelected] = useState<ReadonlySet<string>>(
    () => new Set(initial.entryIds),
  );
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [submissionIds] = useState(createSubmissionIds);
  // In the course's order, which is also the order a test lists them in.
  const entryIds = entries
    .filter((entry) => selected.has(entry.id))
    .map((entry) => entry.id);

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const draft = { name: name.trim(), directions, entryIds };
    const problem = draftProblem(draft, subject);
    if (problem !== null) {
      setStatus(problem);
      return;
    }
    setSaving(true);
    setStatus(null);
    try {
      await save(draft, submissionIds.idFor(draft));
      submissionIds.settle();
    } catch (cause) {
      setStatus(
        failureText(cause, 'Der Test konnte nicht gespeichert werden.'),
      );
      setSaving(false);
    }
  };

  const buttonLabel = saving ? 'Wird gespeichert …' : submitLabel;

  return (
    <form
      aria-busy={saving}
      className={`mt-3 grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_1fr] ${bodyTextClass}`}
      onSubmit={submit}
    >
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-1">
          <label className="eyebrow" htmlFor={nameId}>
            Name
          </label>
          <input
            className={entryWordLineClass}
            id={nameId}
            maxLength={maximumExamNameLength}
            onChange={(event) => setName(event.currentTarget.value)}
            placeholder="Vokabeltest Unité 3"
            value={name}
          />
        </div>
        {isListCourse(subject.kind) ? null : (
          <ExamDirections
            courseDirections={courseDirections}
            onChange={setDirections}
            subject={subject}
            value={directions}
          />
        )}
      </div>
      <fieldset className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <legend className="eyebrow mb-2">
          Abgefragte {courseNouns(subject).plural} ·{' '}
          <span className="text-foreground">{entryIds.length} ausgewählt</span>
        </legend>
        <ExamWordPicker
          entries={entries}
          grouped={!isListCourse(subject.kind)}
          onChange={setSelected}
          selected={selected}
        />
      </fieldset>
      <div className="flex flex-col gap-4 lg:col-start-1 lg:row-start-2">
        <output
          aria-live="polite"
          className={status === null ? undefined : faultClass}
        >
          {status}
        </output>
        <div className={actionRowClass}>
          <Button disabled={saving} enter={true} type="submit">
            {buttonLabel}
          </Button>
          {cancelControl}
        </div>
      </div>
    </form>
  );
};

type ExamDirectionsProps = {
  readonly subject: CourseSubject;
  readonly courseDirections: ReadonlyArray<AnswerDirection>;
  readonly value: ReadonlyArray<AnswerDirection>;
  readonly onChange: (directions: ReadonlyArray<AnswerDirection>) => void;
};

// Synonyms and antonyms share one switch, as in the course settings.
const ExamDirections = ({
  subject,
  courseDirections,
  value,
  onChange,
}: ExamDirectionsProps) => {
  const toggle = (switched: ReadonlyArray<AnswerDirection>) =>
    onChange(
      switched.every((direction) => value.includes(direction))
        ? value.filter((direction) => !switched.includes(direction))
        : answerDirections.filter(
            (direction) =>
              switched.includes(direction) || value.includes(direction),
          ),
    );
  const switches = [
    ...translationDirections.map((direction) => ({
      key: direction,
      label: directionLabel(direction, subject),
      directions: [direction],
    })),
    {
      key: 'relations',
      label: 'Synonyme und Gegenteile',
      directions: relationDirections,
    },
  ];
  const notLearned = unlearnableDirections(value, courseDirections);
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="eyebrow mb-1">Abgefragte Richtungen</legend>
      <div className="flex flex-col">
        {switches.map((candidate) => (
          <DirectionOption
            checked={candidate.directions.every((direction) =>
              value.includes(direction),
            )}
            key={candidate.key}
            label={candidate.label}
            onChange={() => toggle(candidate.directions)}
          />
        ))}
      </div>
      {notLearned.length === 0 ? null : (
        <Callout className="max-w-[62ch]" tone="neutral">
          <p>
            In den Einstellungen ausgeschaltet:{' '}
            {notLearned
              .map((direction) => directionLabel(direction, subject))
              .join(', ')}
            . Neue Karten einer ausgeschalteten Richtung lernst du nicht kennen,
            und eine Runde fragt nur Karten ab, die du schon kennengelernt hast.
          </p>
        </Callout>
      )}
    </fieldset>
  );
};

const DirectionOption = ({
  label,
  checked,
  onChange,
}: {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: () => void;
}) => {
  const id = useId();
  return (
    <label
      className="flex min-h-11 w-fit items-center gap-3.5 font-[650]"
      htmlFor={id}
    >
      <Checkbox checked={checked} id={id} onChange={onChange} />
      {label}
    </label>
  );
};
