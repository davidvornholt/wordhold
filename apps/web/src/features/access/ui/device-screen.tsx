import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../../shared/ui/button';
import { Callout } from '../../../shared/ui/callout';
import { codeFieldClass } from '../../../shared/ui/field-styles';

export type DeviceStatus = 'pending' | 'approved' | 'denied';
export type DeviceDecision = 'approve' | 'deny';

type DeviceScreenProps = {
  /** The code from the link the CLI printed, or empty when typed by hand. */
  readonly initialCode: string;
  /** Looks the code up; this also ties it to the signed-in person. */
  readonly check: (code: string) => Promise<DeviceStatus>;
  readonly decide: (code: string, decision: DeviceDecision) => Promise<void>;
};

type View =
  | 'checking'
  | 'unknown'
  | DeviceStatus
  | 'deciding'
  | 'decision-failed';

const textClass = 'max-w-prose text-base sm:text-[1.0625rem]';

// A code to compare or type is set large in the letters words are set in,
// with figures of one width, so each character can be checked in turn.
const codeClass =
  'rule w-fit pe-[0.1em] pb-1 font-word text-[2.75rem] tabular-nums leading-none tracking-[0.06em] sm:text-[4.5rem]';

// The name of a command, set heavy in the page's own typeface.
const Command = ({ children }: { readonly children: string }) => (
  <code className="font-[650] font-[family-name:inherit]">{children}</code>
);

const CodeForm = ({ onCode }: { readonly onCode: (code: string) => void }) => {
  const [typed, setTyped] = useState('');
  const fieldId = useId();
  const code = typed.trim().toUpperCase();
  return (
    <form
      className="flex flex-col items-start gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        onCode(code);
      }}
    >
      <div className="flex w-full max-w-[22rem] flex-col gap-1">
        <label className="eyebrow" htmlFor={fieldId}>
          Code aus dem Terminal
        </label>
        <input
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          className={codeFieldClass}
          id={fieldId}
          onChange={(event) => setTyped(event.target.value)}
          spellCheck={false}
          value={typed}
        />
      </div>
      <Button disabled={code === ''} enter={true} type="submit">
        Weiter
      </Button>
    </form>
  );
};

const terminalHint = (
  <>
    Starte <Command>wordhold login</Command> noch einmal und öffne den neuen
    Link.
  </>
);

/**
 * Approves a `wordhold login` from a terminal. Approving gives the command a
 * session of its own, which `wordhold logout` ends.
 */
export const DeviceScreen = ({
  initialCode,
  check,
  decide,
}: DeviceScreenProps) => {
  const [code, setCode] = useState(initialCode);
  const [view, setView] = useState<View>('checking');
  // Each lookup counts against a small rate limit, so a code is looked up
  // once even when React runs the effect twice.
  const lookupsRef = useRef(new Map<string, Promise<DeviceStatus>>());

  useEffect(() => {
    if (code === '') {
      return;
    }
    let current = true;
    setView('checking');
    const known = lookupsRef.current.get(code);
    const lookup = known ?? check(code);
    lookupsRef.current.set(code, lookup);
    lookup.then(
      (status) => {
        if (current) {
          setView(status);
        }
      },
      () => {
        if (current) {
          setView('unknown');
        }
      },
    );
    return () => {
      current = false;
    };
  }, [code, check]);

  const choose = async (decision: DeviceDecision) => {
    setView('deciding');
    try {
      await decide(code, decision);
      setView(decision === 'approve' ? 'approved' : 'denied');
    } catch {
      setView('decision-failed');
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <p className={`${textClass} text-muted-foreground`}>
        Mit dem Befehl <Command>wordhold</Command> kann ein KI-Agent auf deinem
        Computer deinen Wortschatz lesen und in deinem Namen Wörter hinzufügen
        oder ändern. Bestätige nur eine Anmeldung, die du gerade selbst mit{' '}
        <Command>wordhold login</Command> gestartet hast, und prüfe, dass der
        Code derselbe ist wie im Terminal.
      </p>
      {code === '' ? <CodeForm onCode={setCode} /> : null}
      {code !== '' && view !== 'unknown' ? (
        <section className="flex flex-col items-start gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="eyebrow">Steht dieser Code in deinem Terminal?</h2>
            <p className={codeClass}>{code}</p>
          </div>
          {view === 'pending' ||
          view === 'deciding' ||
          view === 'decision-failed' ? (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
              <Button
                disabled={view === 'deciding'}
                enter={true}
                onClick={() => choose('approve')}
              >
                Anmeldung bestätigen
              </Button>
              <Button
                disabled={view === 'deciding'}
                onClick={() => choose('deny')}
                variant="quiet"
              >
                Ablehnen
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}
      <output
        className={`${textClass} empty:-mt-8 ${view === 'checking' ? 'text-muted-foreground' : 'font-[650]'}`}
      >
        {view === 'checking' && code !== '' ? 'Der Code wird geprüft …' : null}
        {view === 'approved'
          ? 'Der Befehl ist angemeldet. Du kannst diesen Tab schließen und zum Terminal zurückkehren.'
          : null}
        {view === 'denied'
          ? 'Du hast die Anmeldung abgelehnt. Der Befehl bleibt abgemeldet.'
          : null}
      </output>
      {view === 'unknown' ? (
        <Callout className="max-w-prose" tone="destructive">
          <p className="text-base sm:text-[1.0625rem]">
            Diesen Code gibt es nicht oder er ist abgelaufen. {terminalHint}
          </p>
        </Callout>
      ) : null}
      {view === 'decision-failed' ? (
        <Callout className="max-w-prose" role="alert" tone="destructive">
          <p className="text-base sm:text-[1.0625rem]">
            Das hat nicht geklappt. {terminalHint}
          </p>
        </Callout>
      ) : null}
    </div>
  );
};
