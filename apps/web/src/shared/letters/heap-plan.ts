import type { PilePlan } from './heap';
import { heapExtent } from './heap';
import type { PileStyle } from './pile';
import { clamp } from './random';

// How the heaps on one floor are laid: all with letters of one size, so a
// higher heap is more letters and never larger ones.

export type HeapWish = {
  readonly id: string;
  readonly characters: ReadonlyArray<string>;
  readonly seed: number;
  // How wide the heap may be, in pixels.
  readonly width: number;
};

export type HeapRoom = {
  // How high the heaps may be, in pixels. A phone gives every heap the
  // height it needs instead.
  readonly height: number;
  readonly narrow: boolean;
};

export type PlannedHeap = {
  readonly plan: PilePlan;
  // How high the room above the floor is that the heap lies in, in pixels,
  // which on a phone is as much as this heap needs.
  readonly room: number;
  // How high above the floor the letters may start when they pour in.
  readonly ceiling: number;
};

const STYLE: PileStyle = { peak: 0.2, tries: 16, heaped: true };
const PACKED_AT = 48;
const AIR = 0.05;
const PHONE_SIZE = 46;
const PHONE_LEAST_ROOM = 84;
const SMALLEST_SIZE = 22;
// A small heap has few ways to fall well, so more of them are tried.
const SEEDS_TRIED = 6;
const SEEDS_TRIED_SMALL = 24;
const SMALL_HEAP = 10;

// A heap stands on a narrow footprint that grows slowly with the number of
// letters, so more letters heap higher. In em. Two or three letters get
// room to lie side by side, as one on top of another reads as a figure,
// and a few more get room for two side by side, or they would stand as a
// column.
const footprint = (count: number): number => {
  if (count === 2 || count === 3) {
    return 2.6;
  }
  const width = 1.45 * count ** 0.4 - 0.8;
  return count < 2 ? width : Math.max(width, 1.75);
};

const planAt = (wish: HeapWish, seed: number, size: number): PilePlan => ({
  characters: wish.characters,
  size,
  floorWidth: size * footprint(wish.characters.length),
  seed,
  packedAt: PACKED_AT,
  air: AIR,
  style: STYLE,
});

// Of a few ways the letters can fall, the one that heaps lowest: a tumbled
// heap, where a high one would be a column of letters.
const lowest = (wish: HeapWish): { seed: number; height: number } => {
  let best = { seed: wish.seed, height: Number.POSITIVE_INFINITY };
  const tries =
    wish.characters.length <= SMALL_HEAP ? SEEDS_TRIED_SMALL : SEEDS_TRIED;
  for (let attempt = 0; attempt < tries; attempt += 1) {
    const seed = wish.seed + attempt;
    const height = heapExtent(planAt(wish, seed, PACKED_AT)).height / PACKED_AT;
    if (height < best.height) {
      best = { seed, height };
    }
  }
  return best;
};

// The letters are larger where the heaps have more room.
const largestSize = (roomHeight: number): number =>
  clamp(roomHeight / 5, 54, 96);

export const planHeaps = (
  wishes: ReadonlyArray<HeapWish>,
  room: HeapRoom,
): ReadonlyMap<string, PlannedHeap> => {
  const laid = wishes
    .filter((wish) => wish.characters.length > 0 && wish.width > 0)
    .map((wish) => ({ wish, ...lowest(wish) }));
  const tallest = Math.max(0, ...laid.map((heap) => heap.height));
  let size = room.narrow
    ? PHONE_SIZE
    : clamp(
        (room.height - 5) / Math.max(tallest, 0.1),
        SMALLEST_SIZE,
        largestSize(room.height),
      );
  // No heap is wider than the room its course gives it.
  for (const { wish } of laid) {
    size = Math.min(
      size,
      wish.width / (footprint(wish.characters.length) + 0.15),
    );
  }
  size = Math.floor(size);
  return new Map(
    laid.map(({ wish, seed, height }): [string, PlannedHeap] => {
      const heapRoom = room.narrow
        ? Math.max(PHONE_LEAST_ROOM, Math.ceil(height * size + 14))
        : room.height;
      return [
        wish.id,
        {
          plan: planAt(wish, seed, size),
          room: heapRoom,
          ceiling: heapRoom + (room.narrow ? 16 : 10),
        },
      ];
    }),
  );
};

// When the heap of the course at this place on the floor pours in, in
// seconds after the page opened.
export const pourDelay = (position: number): number => 0.3 + position * 0.14;

const samePlan = (one: PilePlan, other: PilePlan): boolean =>
  one.size === other.size &&
  one.seed === other.seed &&
  one.floorWidth === other.floorWidth &&
  one.characters.join('') === other.characters.join('');

// The plans to keep after planning again: a heap whose plan did not change
// keeps the very same plan, so it is not laid a second time.
export const keepPlans = (
  before: ReadonlyMap<string, PlannedHeap>,
  after: ReadonlyMap<string, PlannedHeap>,
): ReadonlyMap<string, PlannedHeap> => {
  let changed = before.size !== after.size;
  const kept = new Map<string, PlannedHeap>();
  for (const [id, planned] of after) {
    const old = before.get(id);
    if (old && old.room === planned.room && samePlan(old.plan, planned.plan)) {
      kept.set(id, old);
    } else {
      kept.set(id, planned);
      changed = true;
    }
  }
  return changed ? kept : before;
};
