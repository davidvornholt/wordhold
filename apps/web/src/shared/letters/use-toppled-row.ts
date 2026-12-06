import type { RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import { whenLettersReady } from './metrics';
import { toppled } from './row';
import type { RowPlan } from './toppled-row';
import { rowExtent } from './toppled-row';
import { useIsNarrow } from './use-is-narrow';

type PlannedRow = {
  readonly plan: RowPlan;
  // How high the room above the floor is that the letters lie in, in pixels.
  readonly room: number;
  // How high above the floor the letters may start when they pour in.
  readonly ceiling: number;
};

type ToppledRowPlace = {
  // The element the letters lie in: on its bottom edge, from its left edge,
  // as large as its width and height allow.
  readonly placeRef: RefObject<HTMLDivElement | null>;
  // How the row is laid, once the room it has is measured.
  readonly planned: PlannedRow | undefined;
  // On a phone the row makes its own room: the place is given the height of
  // `planned.room`.
  readonly narrow: boolean;
};

const AIR = 0.03;
const MEASURED_AT = 100;
const LARGEST = 84;
const PHONE_LARGEST = 50;
// Room above the letters, in pixels.
const HEADROOM = 6;
const PHONE_HEADROOM = 14;
const PHONE_LEAST_ROOM = 56;

const planRow = (
  characters: ReadonlyArray<string>,
  place: HTMLElement,
  narrow: boolean,
): PlannedRow | undefined => {
  const tipped = toppled(characters.length);
  const measured = rowExtent({
    characters,
    tipped,
    size: MEASURED_AT,
    air: AIR,
  });
  // How large the letters may be for the row to fit the width, and off a
  // phone the height, of its place.
  const size = Math.floor(
    Math.min(
      narrow ? PHONE_LARGEST : LARGEST,
      (place.clientWidth / measured.width) * MEASURED_AT,
      narrow
        ? Number.POSITIVE_INFINITY
        : ((place.clientHeight - HEADROOM) / measured.height) * MEASURED_AT,
    ),
  );
  if (size <= 0) {
    return;
  }
  const height = (measured.height / MEASURED_AT) * size;
  const room = narrow
    ? Math.max(PHONE_LEAST_ROOM, Math.ceil(height + PHONE_HEADROOM))
    : place.clientHeight;
  return {
    plan: { characters, tipped, size, air: AIR },
    room,
    ceiling: room + (narrow ? 16 : 10),
  };
};

const samePlan = (one: PlannedRow | undefined, other: PlannedRow): boolean =>
  one !== undefined &&
  one.room === other.room &&
  one.plan.size === other.plan.size;

// Plans a word that fell over, as a row of its letters, in the room its place
// has, and again whenever that room changes.
export const useToppledRow = (letters: string): ToppledRowPlace => {
  const placeRef = useRef<HTMLDivElement>(null);
  const narrow = useIsNarrow();
  const [planned, setPlanned] = useState<PlannedRow | undefined>(undefined);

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
      const next = planRow(characters, place, narrow);
      // A row whose plan did not change keeps the very same plan, so it is
      // not laid a second time.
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
  }, [letters, narrow]);

  return { placeRef, planned, narrow };
};
