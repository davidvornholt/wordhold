import type { RefObject } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { HeapWish, PlannedHeap } from '../../../shared/letters/heap-plan';
import { keepPlans, planHeaps } from '../../../shared/letters/heap-plan';
import { looseLetters } from '../../../shared/letters/loose-letters';
import { whenLettersReady } from '../../../shared/letters/metrics';
import { hashSeed } from '../../../shared/letters/random';
import { useIsNarrow } from '../../../shared/letters/use-is-narrow';

// A heap stands for the cards that are ready, one letter each. Beyond this
// many it would no longer be a heap that can be taken in at a glance.
const mostLetters = 40;

export type LooseCards = {
  readonly courseId: string;
  readonly ready: number;
  readonly language: string;
};

type Wanted = Omit<HeapWish, 'width'>;

const placeOf = (floor: HTMLElement, id: string): HTMLElement | null =>
  floor.querySelector<HTMLElement>(`[data-heap="${id}"]`);

type FloorHeaps = {
  readonly floorRef: RefObject<HTMLDivElement | null>;
  // How each course's heap is laid, once the room it has is measured.
  readonly planned: ReadonlyMap<string, PlannedHeap>;
  readonly narrow: boolean;
};

// Plans the heaps of the courses on a floor: one letter for every card that
// is ready, in the room the page gives the element named after the course
// (`data-heap`), and again whenever that room changes.
export const useFloorHeaps = (loose: ReadonlyArray<LooseCards>): FloorHeaps => {
  const floorRef = useRef<HTMLDivElement>(null);
  const narrow = useIsNarrow();
  const [planned, setPlanned] = useState<ReadonlyMap<string, PlannedHeap>>(
    () => new Map(),
  );
  const key = loose
    .map((cards) => `${cards.courseId}:${cards.ready}:${cards.language}`)
    .join('|');
  const wanted = useEffectEvent(
    (): ReadonlyArray<Wanted> =>
      loose
        .filter((cards) => cards.ready > 0)
        .map((cards) => {
          const seed = hashSeed(cards.courseId);
          return {
            id: cards.courseId,
            seed,
            characters: looseLetters(
              cards.language,
              Math.min(cards.ready, mostLetters),
              seed,
            ),
          };
        }),
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: The key names the cards the heaps stand for, so the plan runs again when it changes.
  useEffect(() => {
    const floor = floorRef.current;
    if (!floor) {
      return;
    }
    const heaps = wanted();
    let live = true;
    let observer: ResizeObserver | undefined;
    const plan = () => {
      if (!live) {
        return;
      }
      const wishes: Array<HeapWish> = [];
      let height = 0;
      for (const heap of heaps) {
        const place = placeOf(floor, heap.id);
        if (place) {
          wishes.push({ ...heap, width: place.clientWidth });
          height = Math.max(height, place.clientHeight);
        }
      }
      const next = planHeaps(wishes, { height, narrow });
      setPlanned((before) => keepPlans(before, next));
    };
    whenLettersReady(heaps.flatMap((heap) => heap.characters).join(''), () => {
      if (!live) {
        return;
      }
      plan();
      observer = new ResizeObserver(plan);
      for (const heap of heaps) {
        const place = placeOf(floor, heap.id);
        if (place) {
          observer.observe(place);
        }
      }
    });
    return () => {
      live = false;
      observer?.disconnect();
    };
  }, [key, narrow]);

  return { floorRef, planned, narrow };
};
