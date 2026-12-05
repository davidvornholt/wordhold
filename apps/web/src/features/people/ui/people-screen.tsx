import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ruledListClass } from '../../../shared/ui/surface-styles';
import type {
  IssuedCode,
  Person,
  UsagePeriod,
  UsageRow,
} from '../schemas/people-models';
import { AccessCodePanel } from './access-code-panel';
import { InviteForm } from './invite-form';
import { PersonRow } from './person-row';
import { UsagePanel } from './usage-panel';

type PeopleScreenProps = {
  readonly people: ReadonlyArray<Person>;
  readonly usage: ReadonlyArray<UsageRow>;
  readonly period: UsagePeriod;
  readonly onPeriodChange: (period: UsagePeriod) => void;
  readonly renderInspectLink: (person: Person) => ReactNode;
  // The page that redeems a code, as a link to send.
  readonly joinLink: (code: string) => string;
  readonly invite: (name: string, submissionId: string) => Promise<IssuedCode>;
  readonly issueCode: (person: Person) => Promise<IssuedCode>;
  readonly withdrawCode: (person: Person) => Promise<void>;
  readonly setAccess: (person: Person, enabled: boolean) => Promise<void>;
  readonly remove: (person: Person) => Promise<void>;
};

// The administrator's page for the family's accounts. Inviting someone is
// what it is opened for most, so the name field and its key come first.
// Under them is everyone with an account, and last what the AI behind the
// app has cost.
export const PeopleScreen = ({
  people,
  usage,
  period,
  onPeriodChange,
  renderInspectLink,
  joinLink,
  invite,
  issueCode,
  withdrawCode,
  setAccess,
  remove,
}: PeopleScreenProps) => {
  const [issued, setIssued] = useState<IssuedCode | null>(null);
  // A link for someone whose code was withdrawn or replaced no longer works.
  const forget = (person: Person) =>
    setIssued((current) =>
      current?.userId === person.userId ? null : current,
    );
  // A deleted person's row takes its buttons and the dialog that confirmed
  // the deletion with it, so once the list no longer shows them, focus goes
  // to the list heading instead of the page body.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const removingRef = useRef<string | null>(null);
  useEffect(() => {
    const removing = removingRef.current;
    if (
      removing !== null &&
      !people.some((person) => person.userId === removing)
    ) {
      removingRef.current = null;
      headingRef.current?.focus();
    }
  }, [people]);

  return (
    <div className="flex flex-col gap-8">
      <p className="max-w-prose text-base text-muted-foreground sm:text-[1.0625rem]">
        Lade Familienmitglieder ein. Jede Person meldet sich mit einem Passkey
        an und hat eigene Sprachen, Fächer und Sammlungen. Du kannst ihren
        Lernstand ansehen, aber nichts darin ändern.
      </p>
      <InviteForm
        invite={async (name, submissionId) => {
          setIssued(await invite(name, submissionId));
        }}
      />
      {issued === null ? null : (
        <AccessCodePanel
          issued={issued}
          key={issued.code}
          link={joinLink(issued.code)}
          onHide={() => setIssued(null)}
        />
      )}
      <section className="flex max-w-[56rem] flex-col gap-3 pt-4">
        {/* The heading takes focus when a row is deleted. It is not a
            control, so it shows no focus ring. */}
        <h2
          className="font-display text-[1.375rem] outline-none sm:text-2xl"
          ref={headingRef}
          tabIndex={-1}
        >
          Konten
        </h2>
        <ul className={ruledListClass}>
          {people.map((person) => (
            <PersonRow
              actions={{
                issueCode: async (target) => {
                  setIssued(await issueCode(target));
                },
                withdrawCode: async (target) => {
                  await withdrawCode(target);
                  forget(target);
                },
                setAccess: async (target, enabled) => {
                  await setAccess(target, enabled);
                  if (!enabled) {
                    forget(target);
                  }
                },
                remove: async (target) => {
                  removingRef.current = target.userId;
                  try {
                    await remove(target);
                  } catch (error) {
                    removingRef.current = null;
                    throw error;
                  }
                  forget(target);
                },
              }}
              inspectLink={renderInspectLink(person)}
              key={person.userId}
              person={person}
            />
          ))}
        </ul>
      </section>
      <UsagePanel
        onPeriodChange={onPeriodChange}
        period={period}
        rows={usage}
      />
    </div>
  );
};
