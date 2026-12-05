import { useEffect, useRef } from 'react';
import type { LetterHeap as HeapBody, HeapPlan } from './heap';
import { createHeap, pourHeapIn, pushHeapAt, removeHeap } from './heap';
import { whenLettersReady } from './metrics';
import { makePushable } from './pointer';

type LetterHeapProps = {
  // Where the letters lie; nothing is shown while it is not known yet.
  readonly plan: HeapPlan | undefined;
  // Seconds before the letters are poured in, and how high they may start
  // above the floor. Without it the heap lies there at once.
  readonly pour?:
    | { readonly delay: number; readonly ceiling: number }
    | undefined;
  readonly className?: string;
  // Names the element as `data-heap`, for whoever measures the room it has.
  readonly name?: string;
};

// A heap of loose letters on the bottom edge of its element. It says
// nothing that can be read, so it is hidden from assistive technology:
// what it stands for is written beside it.
export const LetterHeap = ({
  plan,
  pour,
  className,
  name,
}: LetterHeapProps) => {
  const elementRef = useRef<HTMLDivElement>(null);
  // When the letters were first asked to pour in. A heap laid again before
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
    let heap: HeapBody | undefined;
    let undoPush: (() => void) | undefined;
    whenLettersReady(plan.characters.join(''), () => {
      if (!live) {
        return;
      }
      const built = createHeap(target, plan);
      heap = built;
      undoPush = makePushable(target, (clientX, clientY, speed) =>
        pushHeapAt(built, clientX, clientY, speed),
      );
      if (pourDelay === undefined) {
        return;
      }
      pourFromRef.current ??= performance.now();
      const waited = (performance.now() - pourFromRef.current) / 1000;
      if (waited < pourDelay) {
        pourHeapIn(
          built,
          pourDelay - waited,
          pourCeiling ?? Number.POSITIVE_INFINITY,
        );
      }
    });
    return () => {
      live = false;
      undoPush?.();
      if (heap) {
        removeHeap(heap);
      }
    };
  }, [plan, pourDelay, pourCeiling]);

  return (
    <div
      aria-hidden="true"
      className={className === undefined ? 'relative' : `relative ${className}`}
      data-heap={name}
      ref={elementRef}
    />
  );
};
