import { type ReactNode, useId, useState } from 'react';
import { useOwnerTimeZone } from '../../../shared/dates/owner-time-zone';
import { Button } from '../../../shared/ui/button';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog';
import { faultClass } from '../../../shared/ui/fault-styles';
import { codeStatus, lastActive, personStatus } from '../schemas/people-labels';
import type { Person } from '../schemas/people-models';

export type PersonActions = {
  readonly issueCode: (person: Person) => Promise<void>;
  readonly withdrawCode: (person: Person) => Promise<void>;
  readonly setAccess: (person: Person, enabled: boolean) => Promise<void>;
  readonly remove: (person: Person) => Promise<void>;
};

type PersonRowProps = {
  readonly person: Person;
  readonly actions: PersonActions;
  // The read-only view of the person's languages, subjects and progress.
  readonly inspectLink: ReactNode;
};

const textClass = 'text-base sm:text-[1.0625rem]';

// An account that is not simply in use is said in ink, so it is seen when
// the list is run down: someone who cannot sign in, or has not yet.
const needsNotice = (person: Person): boolean =>
  !(person.admin || (person.enabled && person.registered));

type ManagingProps = {
  readonly person: Person;
  readonly busy: boolean;
  readonly run: (action: () => Promise<void>) => void;
  readonly actions: PersonActions;
  readonly onDelete: () => void;
};

// What is done to an account now and then: its codes, its access, and
// deleting it. Kept folded away so the list stays a list of people.
const Managing = ({ person, busy, run, actions, onDelete }: ManagingProps) => (
  <>
    {person.enabled ? (
      <Button
        disabled={busy}
        onClick={() => run(() => actions.issueCode(person))}
        variant="quiet"
      >
        {person.registered
          ? 'Wiederherstellungscode erstellen'
          : 'Neue Einladung erstellen'}
      </Button>
    ) : null}
    {person.code === null ? null : (
      <Button
        disabled={busy}
        onClick={() => run(() => actions.withdrawCode(person))}
        variant="quiet"
      >
        Code zurückziehen
      </Button>
    )}
    <Button
      disabled={busy}
      onClick={() => run(() => actions.setAccess(person, !person.enabled))}
      variant="quiet"
    >
      {person.enabled ? 'Zugang sperren' : 'Zugang freigeben'}
    </Button>
    <Button disabled={busy} onClick={onDelete} variant="quiet">
      Löschen
    </Button>
  </>
);

// One account: who it is and how it stands, the way to the person's
// progress, and "Verwalten", which unfolds what else can be done. The
// administrator's own account is managed through GitHub, so their row only
// describes it.
export const PersonRow = ({ person, actions, inspectLink }: PersonRowProps) => {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [managing, setManaging] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const managingId = useId();
  const timeZone = useOwnerTimeZone();

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setFailed(false);
    try {
      await action();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="grid gap-x-8 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline">
      <div className="flex flex-col gap-0.5">
        <h3 className="font-[650] text-lg">{person.name}</h3>
        <p className={`${textClass} text-muted-foreground`}>
          <span
            className={needsNotice(person) ? 'font-[650] text-foreground' : ''}
          >
            {personStatus(person)}
          </span>{' '}
          · {lastActive(person, timeZone)}
        </p>
        {person.code === null ? null : (
          <p className={`${textClass} text-muted-foreground`}>
            {codeStatus(person.code, timeZone)}
          </p>
        )}
      </div>
      {person.admin ? null : (
        <div className="flex flex-wrap items-center gap-x-6">
          {inspectLink}
          <Button
            aria-controls={managingId}
            aria-expanded={managing}
            onClick={() => setManaging((open) => !open)}
            variant="quiet"
          >
            Verwalten
          </Button>
        </div>
      )}
      <div
        className="col-span-full flex flex-wrap items-center gap-x-6 empty:hidden"
        id={managingId}
      >
        {managing ? (
          <Managing
            actions={actions}
            busy={busy}
            onDelete={() => setConfirmingDelete(true)}
            person={person}
            run={run}
          />
        ) : null}
      </div>
      <output
        className={`col-span-full max-w-prose ${textClass} ${failed ? `mt-1 ${faultClass}` : ''}`}
      >
        {failed
          ? `Die Änderung für ${person.name} wurde nicht gespeichert. Lade die Seite neu und versuche es noch einmal.`
          : null}
      </output>
      <ConfirmDialog
        busy={busy}
        cancelLabel="Abbrechen"
        confirmLabel="Endgültig löschen"
        description={`Das Konto von ${person.name} wird mit allen Sprachen, Fächern, Sammlungen, Einträgen, Bibeln, Fotos und Aufnahmen endgültig gelöscht. Die KI-Kosten bleiben in der Übersicht.`}
        onCancel={() => setConfirmingDelete(false)}
        onConfirm={async () => {
          await run(() => actions.remove(person));
          setConfirmingDelete(false);
        }}
        open={confirmingDelete}
        title={`${person.name} löschen?`}
      />
    </li>
  );
};
