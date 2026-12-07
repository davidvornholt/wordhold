import { type SubmitEvent, useId, useState } from 'react';
import { createSubmissionIds } from '../../../shared/forms/submission-ids';
import { Button } from '../../../shared/ui/button';
import { faultClass } from '../../../shared/ui/fault-styles';
import { fieldClass } from '../../../shared/ui/field-styles';
import { maximumPersonNameLength } from '../schemas/people-models';

type InviteFormProps = {
  readonly invite: (name: string, submissionId: string) => Promise<void>;
};

// What the page is for: a name on a line and the page's key beside it.
export const InviteForm = ({ invite }: InviteFormProps) => {
  const fieldId = useId();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [submissionIds] = useState(createSubmissionIds);
  const trimmed = name.trim();

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (trimmed === '') {
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      await invite(trimmed, submissionIds.idFor(trimmed));
      submissionIds.settle();
      setName('');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="flex flex-col items-start" onSubmit={submit}>
      <div className="flex w-full flex-col gap-x-6 gap-y-4 sm:flex-row sm:items-end">
        <div className="flex min-w-0 flex-col gap-1 sm:w-[24rem]">
          <label className="eyebrow" htmlFor={fieldId}>
            Name der neuen Person
          </label>
          <input
            autoComplete="off"
            className={fieldClass}
            disabled={busy}
            id={fieldId}
            maxLength={maximumPersonNameLength}
            onChange={(event) => setName(event.target.value)}
            placeholder="z. B. Anna"
            value={name}
          />
        </div>
        <Button
          className="self-start sm:self-end"
          disabled={busy || trimmed === ''}
          enter={true}
          type="submit"
        >
          Einladung erstellen
        </Button>
      </div>
      <output
        className={`mt-3 text-base empty:mt-0 sm:text-[1.0625rem] ${failed ? faultClass : 'text-muted-foreground'}`}
      >
        {busy ? 'Einladung wird erstellt …' : null}
        {failed
          ? 'Die Einladung wurde nicht erstellt. Versuche es noch einmal.'
          : null}
      </output>
    </form>
  );
};
