import { useEffect, useRef } from 'react';
import { Button } from '../../../shared/ui/button';
import { faultClass } from '../../../shared/ui/fault-styles';

type EntryDeletionProps = {
  readonly deleting: boolean;
  readonly error: string | null;
  readonly onConfirm: () => void;
  readonly onKeep: () => void;
};

// The question whether to delete, asked in place of an entry's details or for
// a selection. Its key names what it does and has the focus, which returns
// there when deleting failed.
export const EntryDeletion = ({
  deleting,
  error,
  onConfirm,
  onKeep,
}: EntryDeletionProps) => {
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (error !== null) {
      confirmRef.current?.focus();
    }
  }, [error]);

  return (
    <div className="flex flex-col gap-5">
      <p className="max-w-[44em]">
        Löschen entfernt auch den Lernstand und alle bisherigen Antworten. Das
        lässt sich nicht rückgängig machen.
      </p>
      {error === null ? null : (
        <p className={faultClass} role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-7 gap-y-2">
        <Button
          autoFocus={true}
          disabled={deleting}
          enter={true}
          onClick={onConfirm}
          ref={confirmRef}
        >
          {deleting ? 'Wird gelöscht …' : 'Endgültig löschen'}
        </Button>
        <Button disabled={deleting} onClick={onKeep} variant="quiet">
          Behalten
        </Button>
      </div>
    </div>
  );
};
