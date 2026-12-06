import {
  type AnswerDirection,
  answerDirections,
  relationDirections,
  translationDirections,
} from '@wordhold/db/schema/directions';
import { useEffect, useId, useRef, useState } from 'react';
import {
  type CourseSubject,
  directionDescription,
  directionLabel,
  isRelationDirection,
} from '../../../shared/directions';
import { germanLabels } from '../../../shared/languages';
import { faultClass } from '../../../shared/ui/fault-styles';
import {
  bodyTextClass,
  rowListClass,
  rowNameClass,
  sectionHeadingClass,
  sectionTextClass,
} from '../../../shared/ui/page-styles';
import { Checkbox } from '../../../shared/ui/selection-controls';
import { statusNoteClass } from '../../../shared/ui/status-note-styles';

type DirectionSettingsProps = {
  readonly initial: ReadonlyArray<AnswerDirection>;
  readonly subject: CourseSubject;
  readonly save: (
    directions: ReadonlyArray<AnswerDirection>,
  ) => Promise<unknown>;
};

// Which directions this course practises at all. Switching one off hides its
// cards without destroying them. Switching it back on resumes learned cards and
// sends untouched ones through the learning pass first. Synonyms and antonyms
// share one switch. Each change saves on its own, which is why there is no
// save button. The controls stay locked until that save settles, so the
// server cannot receive snapshots out of order.
export const DirectionSettings = ({
  initial,
  subject,
  save,
}: DirectionSettingsProps) => {
  const [directions, setDirections] =
    useState<ReadonlyArray<AnswerDirection>>(initial);
  const restoreFocusRef = useRef<HTMLInputElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (saving || restoreFocusRef.current === null) {
      return;
    }
    restoreFocusRef.current.focus();
    restoreFocusRef.current = null;
  }, [saving]);

  const toggle = async (
    switched: ReadonlyArray<AnswerDirection>,
    trigger: HTMLInputElement,
  ) => {
    if (saving) {
      return;
    }
    const next = switched.every((direction) => directions.includes(direction))
      ? directions.filter((value) => !switched.includes(value))
      : answerDirections.filter(
          (value) => switched.includes(value) || directions.includes(value),
        );
    if (next.every(isRelationDirection)) {
      setFailed(false);
      setStatus('Eine Übersetzungsrichtung bleibt immer an.');
      return;
    }
    restoreFocusRef.current = trigger;
    setDirections(next);
    setSaving(true);
    setFailed(false);
    setStatus('Wird gespeichert …');
    try {
      await save(next);
      setStatus('Gespeichert.');
    } catch {
      setDirections(directions);
      setFailed(true);
      setStatus(
        'Speichern fehlgeschlagen. Die Änderung wurde zurückgenommen – versuche es noch einmal.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className={`mt-3 grid gap-x-16 gap-y-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] ${bodyTextClass}`}
    >
      <div className="flex flex-col gap-3">
        <h2 className={sectionHeadingClass}>
          Welche Richtungen sollen regelmäßig eingeplant werden?
        </h2>
        <p className={sectionTextClass}>
          Eine ausgeschaltete Richtung erscheint nicht in deinem Lernplan. Ihr
          bisheriger Stand bleibt erhalten. Beim Einschalten lernst du neue
          Karten dieser Richtung zuerst kennen; bereits gelernte Karten setzen
          ihren Lernplan fort und bleiben für freie Übungen verfügbar.
        </p>
        <p className={sectionTextClass}>
          Jede Änderung wird sofort gespeichert.
        </p>
      </div>
      <div className="flex flex-col gap-5">
        <fieldset
          aria-busy={saving}
          className={`rule-top ${rowListClass}`}
          disabled={saving}
        >
          <legend className="sr-only">Regelmäßige Abfragerichtungen</legend>
          {translationDirections.map((direction) => (
            <DirectionSwitch
              checked={directions.includes(direction)}
              description={directionDescription(direction, subject)}
              key={direction}
              label={directionLabel(direction, subject)}
              onChange={(trigger) => toggle([direction], trigger)}
            />
          ))}
          <DirectionSwitch
            checked={directions.includes('to_synonym')}
            description={`Du siehst eine Vokabel auf ${germanLabels[subject.targetLanguage]} und schreibst ein Synonym oder ein Gegenteil dazu. Nur Vokabeln, zu denen du Synonyme oder Gegenteile gespeichert hast, bekommen diese Karten. Sie werden ohne eigenes Kennenlernen abgefragt, sobald du die Vokabel kennengelernt hast. Ausgeschaltet kommen sie nur in Tests und freien Übungen dran.`}
            label="Synonyme und Gegenteile"
            onChange={(trigger) => toggle(relationDirections, trigger)}
          />
        </fieldset>
        <output
          aria-label="Speicherstatus"
          className={failed ? faultClass : statusNoteClass}
        >
          {status}
        </output>
      </div>
    </section>
  );
};

type DirectionSwitchProps = {
  readonly label: string;
  readonly description: string;
  readonly checked: boolean;
  readonly onChange: (trigger: HTMLInputElement) => void;
};

const DirectionSwitch = ({
  label,
  description,
  checked,
  onChange,
}: DirectionSwitchProps) => {
  const id = useId();
  return (
    <div className="flex items-start gap-3.5 py-4">
      <Checkbox
        aria-describedby={`${id}-description`}
        checked={checked}
        className="mt-0.5"
        id={id}
        onChange={(event) => onChange(event.currentTarget)}
      />
      <span className="flex flex-col gap-1">
        <label className={rowNameClass} htmlFor={id}>
          {label}
        </label>
        <span
          className="max-w-[62ch] text-muted-foreground"
          id={`${id}-description`}
        >
          {description}
        </span>
      </span>
    </div>
  );
};
