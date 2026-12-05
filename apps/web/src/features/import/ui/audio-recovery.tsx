import { useEffect, useEffectEvent } from 'react';
import { countNoun } from '../../../shared/format/count';
import { Button } from '../../../shared/ui/button';
import { faultClass } from '../../../shared/ui/fault-styles';

type AudioRecoveryProps = {
  readonly imported: number | null;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
};

// The key stays in the page while the pronunciation is created, so focus
// stays on it. Meanwhile it is hollow like a key that cannot be pressed.
const waitingKey =
  'aria-disabled:bg-transparent aria-disabled:text-muted-foreground aria-disabled:shadow-[inset_0_0_0_2.5px_var(--input)] aria-disabled:active:translate-y-0';

// What stands in the ledger's place once the page is imported: the entries
// are in, and their pronunciation follows.
export const AudioRecovery = ({
  imported,
  busy,
  error,
  onRetry,
}: AudioRecoveryProps) => {
  const retry = useEffectEvent(onRetry);
  useEffect(() => {
    retry();
  }, []);

  return (
    <div aria-busy={busy} className="flex animate-appear flex-col gap-3">
      <h2 className="font-display text-[1.375rem] sm:text-2xl">
        Import abgeschlossen
      </h2>
      <p className="max-w-[44em] text-muted-foreground">
        {imported === null
          ? 'Die Einträge wurden bereits importiert.'
          : `${countNoun(imported, 'Eintrag wurde', 'Einträge wurden')} importiert.`}{' '}
        Wordhold ergänzt die Aussprache automatisch. Du kannst bereits
        weiterlernen.
      </p>
      {busy || error !== null ? (
        <div className="flex flex-col items-start gap-4 pt-2">
          <p
            className={busy ? '' : faultClass}
            role={busy ? 'status' : 'alert'}
          >
            {busy
              ? 'Aussprache wird erstellt …'
              : 'Die Aussprache konnte noch nicht erstellt werden.'}
          </p>
          <Button
            aria-disabled={busy}
            className={waitingKey}
            enter={true}
            onClick={() => {
              if (!busy) {
                onRetry();
              }
            }}
          >
            {busy ? 'Wird erstellt …' : 'Erneut versuchen'}
          </Button>
        </div>
      ) : null}
    </div>
  );
};
