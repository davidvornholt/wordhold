import type { AnswerDirection } from '@wordhold/db/schema/directions';
import { type ReactNode, useState } from 'react';
import type { ActionVariant } from '../../../shared/ui/action-styles';
import { Button } from '../../../shared/ui/button';
import { faultClass } from '../../../shared/ui/fault-styles';
import { saveStudySelection } from '../services/study-selection-server-fns';

type StudySelectionButtonProps = {
  readonly courseId: string;
  readonly entryIds: ReadonlyArray<string>;
  // A test's directions, so its words are studied only in those.
  readonly directions?: ReadonlyArray<AnswerDirection>;
  // A test's missed cards, so only those are practised.
  readonly cardIds?: ReadonlyArray<string>;
  readonly open: (selectionId: string) => Promise<void>;
  readonly variant?: ActionVariant;
  readonly enter?: boolean;
  readonly className?: string;
  readonly 'aria-label'?: string;
  readonly children: ReactNode;
};

// Studies hand-picked words, or a test's. Their entry IDs could outgrow the
// limits on an address, so the button saves them first and the screen it
// opens names only the saved selection.
export const StudySelectionButton = ({
  courseId,
  entryIds,
  directions,
  cardIds,
  open,
  variant,
  enter = false,
  className,
  'aria-label': ariaLabel,
  children,
}: StudySelectionButtonProps) => {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const start = async () => {
    // The button stays enabled while it saves, so it keeps the focus when
    // saving fails.
    if (busy) {
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      const { selectionId } = await saveStudySelection({
        data: { courseId, entryIds, directions, cardIds },
      });
      await open(selectionId);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        aria-busy={busy}
        aria-disabled={busy}
        aria-label={busy ? undefined : ariaLabel}
        className={className}
        enter={enter}
        onClick={start}
        variant={variant}
      >
        {/* biome-ignore lint/suspicious/noLeakedRender: children is the button's own label, shown whenever it is not saving; nothing is rendered by accident. */}
        {busy ? 'Wird vorbereitet …' : children}
      </Button>
      {failed ? (
        <span className={faultClass} role="alert">
          Die Auswahl konnte nicht geöffnet werden.
        </span>
      ) : null}
    </>
  );
};
