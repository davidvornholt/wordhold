import { type ReactNode, useState } from 'react';
import { Button } from '../../../shared/ui/button';
import { faultClass } from '../../../shared/ui/fault-styles';
import { HoldScene } from './hold-scene';

type SignInPanelProps = {
  readonly signInWithPasskey: () => Promise<void>;
  readonly signInWithGithub: () => Promise<void>;
  // Where someone with an invitation or recovery link sets up a passkey.
  readonly joinLink: ReactNode;
};

type Pending = 'passkey' | 'github' | null;

const textClass = 'text-base text-muted-foreground sm:text-[1.0625rem]';

// The first thing anyone sees of Wordhold: the word the app is about, on
// the floor that the start page keeps once someone is signed in. Under the
// floor is what the app does and its one key, which signs in with a passkey
// and is there at once, as nothing on the page has to finish first. Beside
// the key is the way in for someone who holds an invitation. What is needed
// rarely stands aside: signing in on someone else's device, and GitHub,
// which is kept for the administrator.
export const SignInPanel = ({
  signInWithPasskey,
  signInWithGithub,
  joinLink,
}: SignInPanelProps) => {
  const [pending, setPending] = useState<Pending>(null);
  const [failures, setFailures] = useState(0);
  const [failed, setFailed] = useState(false);

  const run = async (
    method: Exclude<Pending, null>,
    signIn: () => Promise<void>,
  ) => {
    setPending(method);
    setFailed(false);
    try {
      await signIn();
    } catch {
      setFailed(true);
      setFailures((count) => count + 1);
    } finally {
      setPending(null);
    }
  };

  return (
    <>
      <HoldScene failures={failures} holding={pending === 'passkey'} />
      <div className="grid gap-x-12 gap-y-9 pt-6 sm:pt-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
        <div className="flex flex-col items-start">
          <h1
            className="text-balance font-display text-[1.75rem] sm:text-[2.5rem]"
            lang="en"
          >
            From page to memory.
          </h1>
          <p className={`mt-3 max-w-[34em] ${textClass}`}>
            Fotografiere die Vokabelseiten deines Buchs. Wordhold liest sie aus
            und übt die Wörter mit dir, bis sie halten.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-3 *:text-start">
            <Button
              disabled={pending !== null}
              enter={true}
              onClick={() => run('passkey', signInWithPasskey)}
            >
              {pending === 'passkey'
                ? 'Warte auf deinen Passkey …'
                : 'Mit Passkey anmelden'}
            </Button>
            {joinLink}
          </div>
          <output
            className={`mt-4 max-w-prose text-base empty:mt-0 sm:text-[1.0625rem] ${failed ? faultClass : ''}`}
          >
            {failed
              ? 'Die Anmeldung hat nicht geklappt. Versuche es noch einmal, nimm einen Passkey von einem anderen Gerät oder bitte um einen Wiederherstellungscode.'
              : null}
          </output>
        </div>
        <section className="flex flex-col items-start gap-1.5 lg:pt-2">
          <h2 className="eyebrow">Auf einem fremden Gerät?</h2>
          <p className={`max-w-[26em] ${textClass}`}>
            Wähle in der Passkey-Abfrage „Anderes Gerät verwenden“ und scanne
            den QR-Code mit deinem Handy.
          </p>
        </section>
        <section className="flex flex-col items-start lg:pt-2">
          <h2 className="eyebrow">Administrator</h2>
          <Button
            disabled={pending !== null}
            onClick={() => run('github', signInWithGithub)}
            variant="quiet"
          >
            {pending === 'github'
              ? 'Weiter zu GitHub …'
              : 'Mit GitHub anmelden'}
          </Button>
        </section>
      </div>
    </>
  );
};
