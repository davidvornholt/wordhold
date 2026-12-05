import type { RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { PlannedHeap } from './heap-plan';
import { planHeaps } from './heap-plan';
import { whenLettersReady } from './metrics';
import { useIsNarrow } from './use-is-narrow';

const ID = 'heap';

type LooseHeap = {
  // The element the heap lies in: the letters lie on its bottom edge and
  // are as large as its width and height allow.
  readonly placeRef: RefObject<HTMLDivElement | null>;
  // How the heap is laid, once the room it has is measured.
  readonly planned: PlannedHeap | undefined;
  // On a phone the heap makes its own room: the place is given the height
  // of `planned.room`.
  readonly narrow: boolean;
};

const samePlan = (one: PlannedHeap | undefined, other: PlannedHeap): boolean =>
  one !== undefined &&
  one.room === other.room &&
  one.plan.size === other.plan.size &&
  one.plan.floorWidth === other.plan.floorWidth;

// Plans one heap of these letters in the room its place has, and again
// whenever that room changes. `letters` are the characters in one string.
export const useLooseHeap = (letters: string, seed: number): LooseHeap => {
  const placeRef = useRef<HTMLDivElement>(null);
  const narrow = useIsNarrow();
  const [planned, setPlanned] = useState<PlannedHeap | undefined>(undefined);

  useEffect(() => {
    const place = placeRef.current;
    if (!place) {
      return;
    }
    let live = true;
    let observer: ResizeObserver | undefined;
    const characters = [...letters];
    const plan = () => {
      if (!live) {
        return;
      }
      const next = planHeaps(
        [{ id: ID, characters, seed, width: place.clientWidth }],
        { height: place.clientHeight, narrow },
      ).get(ID);
      // A heap whose plan did not change keeps the very same plan, so it
      // is not laid a second time.
      setPlanned((before) =>
        next === undefined || samePlan(before, next) ? before : next,
      );
    };
    whenLettersReady(letters, () => {
      if (!live) {
        return;
      }
      plan();
      observer = new ResizeObserver(plan);
      observer.observe(place);
    });
    return () => {
      live = false;
      observer?.disconnect();
    };
  }, [letters, seed, narrow]);

  return { placeRef, planned, narrow };
};
