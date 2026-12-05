import type { Body } from './engine';
import { GRAVITY, prefersReducedMotion, retire, wake } from './engine';
import type { Mover } from './flight';
import {
  endFlight,
  MIDDLE_PIVOT,
  middleOrigin,
  paintFlight,
  startFlight,
  stepFlight,
} from './flight';
import type { Glyph } from './metrics';
import { glyphOf, isNarrow } from './metrics';
import type { Pile, PileStyle } from './pile';
import { packPile } from './pile';
import { clamp, seededRandom } from './random';

// A heap of loose letters on a floor: what is not learned yet, or due. No
// word can be read from it. The letters lie where the pile was packed; a
// push makes them hop and rock, and they can be poured in from above.

export type HeapLetter = Mover & {
  readonly character: string;
  // Degrees the letter lies at, and how far it rocks from that now.
  readonly restAngle: number;
  swing: number;
  // The middle of the letter, from the heap's left edge and its floor.
  readonly middleX: number;
  readonly middleHeight: number;
};

export type LetterHeap = Body & {
  readonly element: HTMLElement;
  readonly letters: ReadonlyArray<HeapLetter>;
  readonly size: number;
  readonly height: number;
  resting: boolean;
};

export type HeapPlan = {
  readonly characters: ReadonlyArray<string>;
  // The size the letters are drawn at, and the width of the floor.
  readonly size: number;
  readonly floorWidth: number;
  readonly seed: number;
  // The size the pile is packed at, so it is the same pile on every screen.
  readonly packedAt?: number;
  // Air between two letters, in em.
  readonly air?: number;
  // Where the floor starts, from the element's left edge.
  readonly offset?: number;
  readonly style: PileStyle;
};

const HEAP_GRAVITY = 3000;

const paintLetter = (letter: HeapLetter): void => {
  if (letter.flight) {
    paintFlight(letter, letter.flight);
    return;
  }
  const lifted = letter.y === 0 ? '' : `translate(0,${letter.y.toFixed(1)}px) `;
  letter.element.style.transform = `${lifted}rotate(${(letter.restAngle + letter.swing).toFixed(2)}deg)`;
};

const stepLetter = (letter: HeapLetter, seconds: number): boolean => {
  if (letter.flight) {
    stepFlight(letter, letter.flight, seconds);
    return false;
  }
  let resting = true;
  if (letter.y < 0 || letter.fallSpeed < 0) {
    letter.fallSpeed += HEAP_GRAVITY * seconds;
    letter.y += letter.fallSpeed * seconds;
    if (letter.y >= 0) {
      letter.y = 0;
      letter.fallSpeed = 0;
    }
    resting = false;
  }
  letter.spin += (-700 * letter.swing - 16 * letter.spin) * seconds;
  letter.swing += letter.spin * seconds;
  return (
    resting && Math.abs(letter.swing) <= 0.15 && Math.abs(letter.spin) <= 3
  );
};

const stepHeap = (heap: LetterHeap, seconds: number): void => {
  let resting = true;
  for (const letter of heap.letters) {
    if (!stepLetter(letter, seconds)) {
      resting = false;
    }
  }
  heap.resting = resting;
  if (resting) {
    for (const letter of heap.letters) {
      letter.swing = 0;
      letter.spin = 0;
    }
  }
};

const restHeap = (heap: LetterHeap): void => {
  for (const letter of heap.letters) {
    if (letter.flight) {
      endFlight(letter, letter.flight);
    }
    letter.swing = 0;
    letter.spin = 0;
    letter.y = 0;
    letter.fallSpeed = 0;
    paintLetter(letter);
  }
  heap.resting = true;
};

type Packed = {
  readonly pile: Pile;
  readonly glyphs: ReadonlyArray<Glyph>;
  // How much larger the letters are drawn than they were packed.
  readonly scale: number;
};

const packPlan = (plan: HeapPlan): Packed => {
  const packedAt = plan.packedAt ?? plan.size;
  const scale = plan.size / packedAt;
  const air = plan.air ?? 0;
  const glyphs = plan.characters.map((character) => glyphOf(character));
  const pile = packPile(
    glyphs.map((glyph, index) => ({
      character: plan.characters[index] ?? '',
      width: (glyph.width + air) * packedAt,
      height: (glyph.height + air) * packedAt,
    })),
    plan.floorWidth / scale,
    plan.seed,
    plan.style,
  );
  return { pile, glyphs, scale };
};

// How high the letters of a plan lie, in pixels.
export const heapHeight = (plan: HeapPlan): number => {
  const { pile, scale } = packPlan(plan);
  return pile.height * scale;
};

// Lay a heap in an element, whose bottom edge is the floor.
export const createHeap = (
  element: HTMLElement,
  plan: HeapPlan,
): LetterHeap => {
  const { pile, glyphs, scale } = packPlan(plan);
  element.replaceChildren();
  element.style.fontSize = `${plan.size}px`;
  const letters = glyphs.flatMap((glyph, index): Array<HeapLetter> => {
    const place = pile.places[index];
    if (!place) {
      return [];
    }
    const middleX = (plan.offset ?? 0) + place.x * scale;
    const middleHeight = place.middle * scale;
    const letterElement = document.createElement('i');
    letterElement.className = 'letter letter-loose';
    letterElement.textContent = plan.characters[index] ?? '';
    letterElement.style.left = `${(middleX - glyph.centerX * plan.size).toFixed(1)}px`;
    letterElement.style.bottom = `${(middleHeight - glyph.centerY * plan.size).toFixed(1)}px`;
    letterElement.style.transformOrigin = middleOrigin(glyph);
    element.append(letterElement);
    return [
      {
        element: letterElement,
        glyph,
        character: plan.characters[index] ?? '',
        restAngle: (place.angle * 180) / Math.PI,
        swing: 0,
        middleX,
        middleHeight,
        flight: undefined,
        x: 0,
        y: 0,
        fallSpeed: 0,
        spin: 0,
        pivot: MIDDLE_PIVOT,
      },
    ];
  });
  const heap: LetterHeap = {
    element,
    letters,
    size: plan.size,
    height: pile.height * scale,
    resting: true,
    awake: false,
    step: (seconds) => stepHeap(heap, seconds),
    paint: () => {
      for (const letter of heap.letters) {
        paintLetter(letter);
      }
    },
    isResting: () => heap.resting,
    rest: () => restHeap(heap),
  };
  heap.paint();
  return heap;
};

export const removeHeap = (heap: LetterHeap): void => {
  retire(heap);
  heap.element.replaceChildren();
};

// Pour the letters in from above, the lowest first. They all start from
// one height just above the finished heap and below the ceiling given, so
// none crosses what stands above the heap.
export const pourHeapIn = (
  heap: LetterHeap,
  delay: number,
  ceiling: number,
): void => {
  if (prefersReducedMotion()) {
    return;
  }
  const narrow = isNarrow();
  const random = seededRandom(heap.letters.length * 97 + 3);
  const above = heap.height + (narrow ? 4 : 12);
  const scatter = narrow ? 10 : 22;
  const highest = ceiling - heap.size * 0.36;
  for (const [index, letter] of heap.letters.entries()) {
    const y = -Math.max(
      6,
      Math.min(above + scatter * random(), highest) - letter.middleHeight,
    );
    const x = (random() - 0.5) * 70;
    startFlight(letter, {
      x,
      y,
      angle: letter.restAngle + (random() - 0.5) * 260,
      toAngle: letter.restAngle,
      duration: Math.sqrt((2 * -y) / GRAVITY),
      delay: delay + index * 0.017,
    });
  }
  wake(heap);
};

// A pointer at this place makes the letters near it hop.
export const pushHeapAt = (
  heap: LetterHeap,
  clientX: number,
  clientY: number,
  speed: number,
): void => {
  if (prefersReducedMotion()) {
    return;
  }
  const bounds = heap.element.getBoundingClientRect();
  const reach = heap.size * 0.95;
  let pushed = false;
  for (const letter of heap.letters) {
    const distance = Math.hypot(
      letter.middleX - (clientX - bounds.left),
      letter.middleHeight - (bounds.bottom - clientY),
    );
    if (distance < reach && !letter.flight && letter.y === 0) {
      const near = 1 - distance / reach;
      letter.fallSpeed = -(70 + 130 * near);
      letter.spin += clamp(speed || 0.4, -2, 2) * 90 * near;
      pushed = true;
    }
  }
  if (pushed) {
    wake(heap);
  }
};
