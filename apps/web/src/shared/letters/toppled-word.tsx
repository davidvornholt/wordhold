import { useEffect, useRef } from 'react';
import { whenLettersReady } from './metrics';
import { makePushable } from './pointer';
import type { RowPlan, ToppledRow } from './toppled-row';
import {
  createToppledRow,
  pourRowIn,
  pushRowAt,
  removeToppledRow,
} from './toppled-row';

type ToppledWordProps = {
  // Where the letters lie; nothing is shown while it is not known yet.
  readonly plan: RowPlan | undefined;
  // Seconds before the letters are poured in, and how high they may start
  // above the floor. Without it the word lies there at once.
  readonly pour?:
    | { readonly delay: number; readonly ceiling: number }
    | undefined;
  readonly className?: string;
};

// A word that fell over, as loose letters on the bottom edge of its
// element. It says only what the page says beside it, so it is hidden from
// assistive technology.
export const ToppledWord = ({ plan, pour, className }: ToppledWordProps) => {
  const elementRef = useRef<HTMLDivElement>(null);
  // When the letters were first asked to pour in. A row laid again before
  // they started, because its room changed, still pours at that moment; one
  // laid later lies still.
  const pourFromRef = useRef<number | undefined>(undefined);
  const pourDelay = pour?.delay;
  const pourCeiling = pour?.ceiling;

  useEffect(() => {
    const target = elementRef.current;
    if (!(target && plan)) {
      return;
    }
    let live = true;
    let row: ToppledRow | undefined;
    let undoPush: (() => void) | undefined;
    whenLettersReady(plan.characters.join(''), () => {
      if (!live) {
        return;
      }
      const built = createToppledRow(target, plan);
      row = built;
      undoPush = makePushable(target, (push) => pushRowAt(built, push));
      if (pourDelay === undefined) {
        return;
      }
      pourFromRef.current ??= performance.now();
      const waited = (performance.now() - pourFromRef.current) / 1000;
      if (waited < pourDelay) {
        pourRowIn(
          built,
          pourDelay - waited,
          pourCeiling ?? Number.POSITIVE_INFINITY,
        );
      }
    });
    return () => {
      live = false;
      undoPush?.();
      if (row) {
        removeToppledRow(row);
      }
    };
  }, [plan, pourDelay, pourCeiling]);

  return (
    <div
      aria-hidden="true"
      className={className === undefined ? 'relative' : `relative ${className}`}
      ref={elementRef}
    />
  );
};
