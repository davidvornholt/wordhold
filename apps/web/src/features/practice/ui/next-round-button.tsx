import { useRouter } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { Button } from '../../../shared/ui/button';

type NextRoundButtonProps = {
  // Starts the next round once the page has reloaded its data.
  readonly onReloaded: () => void;
  readonly children: ReactNode;
};

// The summary's key to another round, which needs the page's current data.
// It does nothing while that data loads, so a second press can't start
// another reload that replaces the first. It stays enabled, so it keeps the
// focus meanwhile.
export const NextRoundButton = ({
  onReloaded,
  children,
}: NextRoundButtonProps) => {
  const router = useRouter();
  const [reloading, setReloading] = useState(false);
  const reload = async () => {
    if (reloading) {
      return;
    }
    setReloading(true);
    try {
      await router.invalidate();
    } finally {
      setReloading(false);
    }
    onReloaded();
  };
  return (
    <Button
      aria-busy={reloading}
      aria-disabled={reloading}
      enter={true}
      onClick={reload}
    >
      {/* biome-ignore lint/suspicious/noLeakedRender: children is the button's own label, shown whenever it is not reloading; nothing is rendered by accident. */}
      {reloading ? 'Wird vorbereitet …' : children}
    </Button>
  );
};
