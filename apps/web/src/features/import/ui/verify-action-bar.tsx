import { useSyncExternalStore } from 'react';
import { Button } from '../../../shared/ui/button';
import { ledgerInset } from './ledger-grid';

const subscribeToNothing = () => () => undefined;

const applePlatform = /Mac|iPhone|iPad/u;

// The platform never changes while the page is open. The server renders the
// Windows and Linux hint, and Apple devices swap in theirs after hydration.
const useApplePlatform = (): boolean =>
  useSyncExternalStore(
    subscribeToNothing,
    () => applePlatform.test(globalThis.navigator.userAgent),
    () => false,
  );

type VerifyActionBarProps = {
  readonly busy: boolean;
  readonly busyLabel: string;
  readonly submittable: boolean;
  readonly submitLabel: string;
  // What the submit leaves out or still waits for, if anything.
  readonly status: string | null;
  readonly removalNotice: string | null;
};

// Closes the ledger with the screen's key. Its status line also announces a
// removal, which the ledger shows in the removed entry's place. Enter inside
// a field moves down the ledger, so the way to press the key from a field is
// named under it where there is a keyboard. A long label, such as a batch
// page's, breaks on a phone rather than running off the screen.
export const VerifyActionBar = ({
  busy,
  busyLabel,
  submittable,
  submitLabel,
  status,
  removalNotice,
}: VerifyActionBarProps) => {
  const apple = useApplePlatform();
  const label = busy ? busyLabel : submitLabel;
  return (
    <div className={`${ledgerInset} flex flex-col items-start gap-2`}>
      <div className="flex flex-wrap items-center gap-x-7 gap-y-2">
        <p className="text-muted-foreground" role="status">
          {removalNotice === null ? null : (
            <span className="sr-only">{removalNotice} </span>
          )}
          {status}
        </p>
        <Button
          aria-keyshortcuts="Control+Enter Meta+Enter"
          className="order-first max-sm:whitespace-normal max-sm:text-start max-sm:leading-tight"
          disabled={!submittable}
          enter={true}
          type="submit"
        >
          {label}
        </Button>
      </div>
      <p
        aria-hidden={true}
        className="pointer-fine:block hidden text-muted-foreground text-sm"
      >
        Aus einem Feld heraus: {apple ? '⌘' : 'Strg'} + Enter
      </p>
    </div>
  );
};
