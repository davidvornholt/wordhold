import { type SubmitEvent, useId, useState } from 'react';
import { Button } from '../../../shared/ui/button';
import { Callout } from '../../../shared/ui/callout';
import { faultClass } from '../../../shared/ui/fault-styles';
import { longCodeFieldClass } from '../../../shared/ui/field-styles';

// Longer input is not a code; the server rejects it as well.
const maximumCodeLength = 100;

const textClass = 'max-w-prose text-base sm:text-[1.0625rem]';

type JoinScreenProps = {
  // The code from the link that opened the page, if any.
  readonly initialCode: string;
  readonly register: (code: string) => Promise<void>;
};

// Redeems an invitation or a recovery code. Most people arrive through a
// link that carries the code, so the page is one line to check and one key.
export const JoinScreen = ({ initialCode, register }: JoinScreenProps) => {
  const fieldId = useId();
  const [code, setCode] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const trimmed = code.trim();

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (trimmed === '') {
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      await register(trimmed);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <p className={`${textClass} text-muted-foreground`}>
        Mit dem Code aus deiner Einladung speicherst du einen Passkey auf diesem
        Gerät. Danach meldest du dich damit an, ganz ohne Passwort.
      </p>
      <form className="flex flex-col items-start gap-5" onSubmit={submit}>
        <div className="flex w-full max-w-[44rem] flex-col gap-1">
          <label className="eyebrow" htmlFor={fieldId}>
            Einladungs- oder Wiederherstellungscode
          </label>
          <input
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className={longCodeFieldClass}
            disabled={busy}
            id={fieldId}
            maxLength={maximumCodeLength}
            onChange={(event) => setCode(event.target.value)}
            spellCheck={false}
            value={code}
          />
        </div>
        <div className="flex flex-col items-start">
          <Button disabled={busy || trimmed === ''} enter={true} type="submit">
            {busy ? 'Warte auf dein Gerät …' : 'Passkey speichern'}
          </Button>
          <output
            className={`mt-3 empty:mt-0 ${textClass} ${failed ? faultClass : ''}`}
          >
            {failed
              ? 'Das hat nicht geklappt. Versuche es noch einmal. Wenn der Code abgelaufen ist oder schon benutzt wurde, bitte um einen neuen.'
              : null}
          </output>
        </div>
      </form>
      <Callout className="max-w-prose" tone="neutral">
        <p className="text-base sm:text-[1.0625rem]">
          Ein Wiederherstellungscode ersetzt deine bisherigen Passkeys und
          meldet dich auf allen anderen Geräten ab. Deine Sprachen, Fächer und
          Sammlungen bleiben erhalten.
        </p>
      </Callout>
    </div>
  );
};
