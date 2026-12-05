import { useState } from 'react';
import { Button } from '../../../shared/ui/button';
import { faultClass } from '../../../shared/ui/fault-styles';
import { ruledListClass } from '../../../shared/ui/surface-styles';
import { type OwnPasskey, passkeyStorage } from '../schemas/passkey-models';

type PasskeysScreenProps = {
  readonly passkeys: ReadonlyArray<OwnPasskey>;
  readonly add: () => Promise<void>;
};

type Status = 'idle' | 'busy' | 'added' | 'failed';

const textClass = 'max-w-prose text-base sm:text-[1.0625rem]';

// A person's own passkeys: what the page is for is saving another one, so
// that is its key; the list under it shows what is saved already.
export const PasskeysScreen = ({ passkeys, add }: PasskeysScreenProps) => {
  const [status, setStatus] = useState<Status>('idle');

  return (
    <div className="flex flex-col gap-8">
      <p className={`${textClass} text-muted-foreground`}>
        Speichere einen weiteren Passkey auf einem anderen Gerät, das dir
        gehört, damit du dich auch ohne dein Handy anmelden kannst. Dein Gerät
        oder dein Passwortmanager entscheidet, wo er gespeichert wird.
      </p>
      <div className="flex flex-col items-start">
        <Button
          disabled={status === 'busy'}
          enter={true}
          onClick={async () => {
            setStatus('busy');
            try {
              await add();
              setStatus('added');
            } catch {
              setStatus('failed');
            }
          }}
        >
          {status === 'busy' ? 'Warte auf dein Gerät …' : 'Passkey hinzufügen'}
        </Button>
        <output
          className={`mt-3 empty:mt-0 ${textClass} ${status === 'failed' ? faultClass : 'font-[650]'}`}
        >
          {status === 'added' ? 'Passkey hinzugefügt.' : null}
          {status === 'failed'
            ? 'Der Passkey wurde nicht hinzugefügt. Melde dich ab und wieder an und versuche es innerhalb von zehn Minuten noch einmal.'
            : null}
        </output>
      </div>
      <section className="flex max-w-[56rem] flex-col gap-3 pt-2">
        <h2 className="font-display text-[1.375rem] sm:text-2xl">
          Deine Passkeys
        </h2>
        <ul className={ruledListClass}>
          {passkeys.map((passkey) => (
            <li
              className="flex flex-col gap-x-8 gap-y-0.5 py-3.5 sm:flex-row sm:items-baseline sm:justify-between"
              key={passkey.id}
            >
              <span className="font-[650] text-lg">
                {passkey.name ?? 'Passkey'}
              </span>
              <span className="text-base text-muted-foreground sm:text-[1.0625rem]">
                {passkeyStorage(passkey)}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <p className={`${textClass} text-muted-foreground`}>
        Gerät verloren oder alle Passkeys weg? Bitte um einen
        Wiederherstellungscode. Er ersetzt deine alten Passkeys.
      </p>
    </div>
  );
};
