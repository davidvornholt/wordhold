import { useEffect, useId, useRef, useState } from 'react';
import { useOwnerTimeZone } from '../../../shared/dates/owner-time-zone';
import { Button } from '../../../shared/ui/button';
import { Callout } from '../../../shared/ui/callout';
import { faultClass } from '../../../shared/ui/fault-styles';
import { fieldClass } from '../../../shared/ui/field-styles';
import { codeExpiry } from '../schemas/people-labels';
import type { IssuedCode } from '../schemas/people-models';

type AccessCodePanelProps = {
  readonly issued: IssuedCode;
  // The page a person opens to save a passkey with this code.
  readonly link: string;
  readonly onHide: () => void;
};

type CopyState = 'idle' | 'copied' | 'failed';

const textClass = 'text-base sm:text-[1.0625rem]';

// Shown once, right after the code was created: only its digest is stored,
// so the link cannot be displayed again later. Copying it is what comes
// next, so that is the key here.
export const AccessCodePanel = ({
  issued,
  link,
  onHide,
}: AccessCodePanelProps) => {
  const fieldId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [copy, setCopy] = useState<CopyState>('idle');
  const timeZone = useOwnerTimeZone();
  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  const recovery = issued.kind === 'recovery';

  return (
    <section aria-labelledby={`${fieldId}-heading`}>
      <Callout className="max-w-[56rem] animate-appear gap-4" tone="positive">
        <h2
          className="font-display text-[1.375rem] outline-none sm:text-2xl"
          id={`${fieldId}-heading`}
          ref={headingRef}
          tabIndex={-1}
        >
          {recovery ? 'Wiederherstellungscode' : 'Einladung'} für {issued.name}
        </h2>
        <p className={`max-w-prose ${textClass}`}>
          Schick {issued.name} diesen Link direkt, zum Beispiel per Nachricht.
          Er funktioniert einmal und bis{' '}
          {codeExpiry(issued.expiresAt, timeZone)}. Wer ihn öffnet, speichert
          einen Passkey auf dem eigenen Gerät.
          {recovery
            ? ` Der neue Passkey ersetzt alle bisherigen, und ${issued.name} wird auf allen Geräten abgemeldet.`
            : ''}
        </p>
        <div className="flex flex-col gap-1">
          <label className="eyebrow" htmlFor={fieldId}>
            Link zum Einrichten
          </label>
          <input
            className={fieldClass}
            id={fieldId}
            onFocus={(event) => event.target.select()}
            readOnly={true}
            value={link}
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
          <Button
            enter={true}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopy('copied');
              } catch {
                setCopy('failed');
              }
            }}
          >
            Link kopieren
          </Button>
          <Button onClick={onHide} variant="quiet">
            Ausblenden
          </Button>
        </div>
        <output
          className={`empty:-mt-4 ${textClass} ${copy === 'failed' ? faultClass : 'font-[650]'}`}
        >
          {copy === 'copied' ? 'Link kopiert.' : null}
          {copy === 'failed'
            ? 'Kopieren hat nicht geklappt. Markiere den Link im Feld und kopiere ihn selbst.'
            : null}
        </output>
      </Callout>
    </section>
  );
};
