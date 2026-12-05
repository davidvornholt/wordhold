import type { RefObject } from 'react';
import { useEffect } from 'react';
import { useIsNarrow } from '../../../shared/letters/use-is-narrow';

// The room above the floor is at least this high, which is also what the
// stylesheet gives it before the page is measured.
const leastRoom = 100;
// At most this share of the window's height, so the floor stays a floor.
const largestShare = 0.5;

const rowsOf = (floor: HTMLElement): number => {
  const tops = new Set<number>();
  for (const heap of floor.querySelectorAll<HTMLElement>('[data-heap]')) {
    tops.add(heap.getBoundingClientRect().top);
  }
  return Math.max(1, tops.size);
};

type Stage = {
  readonly stageRef: RefObject<HTMLElement | null>;
  // What stands above the floor.
  readonly topRef: RefObject<HTMLElement | null>;
  readonly floorRef: RefObject<HTMLElement | null>;
};

// The first screen of the overview is as high as the window, with the floor
// at its bottom. The room above the floor, where the heaps lie, takes what
// the words above it leave: it is written to the stage as --heap-h. A
// phone scrolls instead, and each heap there makes its own room.
export const useFloorRoom = ({ stageRef, topRef, floorRef }: Stage): void => {
  const narrow = useIsNarrow();

  useEffect(() => {
    const stage = stageRef.current;
    const top = topRef.current;
    const floor = floorRef.current;
    if (!(stage && top && floor) || narrow) {
      return;
    }
    let room = leastRoom;
    let frame = 0;
    const measure = () => {
      const target = Number.parseFloat(getComputedStyle(stage).minHeight) || 0;
      const spare = target - top.offsetHeight - floor.offsetHeight;
      const next = Math.round(
        Math.min(
          Math.max(leastRoom, room + spare / rowsOf(floor)),
          Math.max(leastRoom, globalThis.innerHeight * largestShare),
        ),
      );
      if (next !== room) {
        room = next;
        stage.style.setProperty('--heap-h', `${next}px`);
      }
    };
    // Measured on the next frame: writing the room changes the sizes that
    // are being observed.
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    observer.observe(stage);
    observer.observe(top);
    observer.observe(floor);
    measure();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      stage.style.removeProperty('--heap-h');
    };
  }, [stageRef, topRef, floorRef, narrow]);
};
