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
import { glyphOf, isNarrow, outlineOf } from './metrics';
import type { PileStyle } from './pile';
import { packPile } from './pile';
import type { Push } from './pointer';
import { clamp, seededRandom } from './random';
import type { Lying, Outline } from './row';
import { layRow, reachBelow } from './row';

// Loose letters on a floor. In a pile they are what is not learned yet, or
// due, and no word can be read from them. In a row they are a word that
// fell over where it stood. The letters lie where they were laid; a pointer
// that passes rocks them, a press makes them hop, and they can be poured in
// from above.

export type HeapLetter = Mover & {
  readonly character: string;
  // Degrees the letter lies at, and how far it rocks from that now.
  readonly restAngle: number;
  swing: number;
  // The middle of the letter, from the heap's left edge and its floor.
  readonly middleX: number;
  readonly middleHeight: number;
  // The outline of the letter's ink, in pixels.
  readonly outline: Outline;
  // The spring the letter rocks on. Each letter has its own, so letters
  // pushed together do not rock in step.
  readonly stiffness: number;
  readonly damping: number;
};

export type LetterHeap = Body & {
  readonly element: HTMLElement;
  readonly letters: ReadonlyArray<HeapLetter>;
  readonly size: number;
  readonly height: number;
  resting: boolean;
};

type LooseLetters = {
  readonly characters: ReadonlyArray<string>;
  // The size the letters are drawn at.
  readonly size: number;
  // Air between two letters, in em.
  readonly air?: number;
  // Where the floor starts, from the element's left edge.
  readonly offset?: number;
};

// Letters packed into a pile, in no order.
export type PilePlan = LooseLetters & {
  readonly floorWidth: number;
  readonly seed: number;
  // The size the pile is packed at, so it is the same pile on every screen.
  readonly packedAt?: number;
  readonly style: PileStyle;
};

// Letters that lie in a row in the order given.
export type RowPlan = LooseLetters & {
  // How far each letter has tipped, in radians and clockwise.
  readonly tipped: ReadonlyArray<number>;
};

export type HeapPlan = PilePlan | RowPlan;

const HEAP_GRAVITY = 3000;
const RADIANS = Math.PI / 180;

// A letter rocks about this often in a second, and each a little faster or
// slower than that. A swing dies down over two or three rocks.
const ROCKS_PER_SECOND = 1.9;
const ROCK_SPREAD = 0.3;
const ROCK_DAMPING_RATIO = 0.24;
// Degrees per second, and degrees. However often a letter is pushed, it
// turns no faster and no further, so a pointer that stays among the letters
// cannot make them tremble.
const FASTEST_ROCK = 150;
const FARTHEST_ROCK = 15;
// Degrees per second that a pointer passing right over a letter adds for
// each pixel per millisecond it moves at.
const PUSH_PER_SPEED = 46;

const paintLetter = (letter: HeapLetter): void => {
  if (letter.flight) {
    paintFlight(letter, letter.flight);
    return;
  }
  // A letter that rocks rolls on what it lies on: its lowest point stays at
  // the height it rests at, so its middle rises and falls as it turns.
  const turned = letter.restAngle + letter.swing;
  const raised =
    letter.swing === 0
      ? 0
      : reachBelow(letter.outline, turned * RADIANS) -
        reachBelow(letter.outline, letter.restAngle * RADIANS);
  const y = letter.y - raised;
  const lifted = y === 0 ? '' : `translate(0,${y.toFixed(1)}px) `;
  letter.element.style.transform = `${lifted}rotate(${turned.toFixed(2)}deg)`;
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
  letter.spin +=
    (-letter.stiffness * letter.swing - letter.damping * letter.spin) * seconds;
  letter.swing += letter.spin * seconds;
  if (Math.abs(letter.swing) > FARTHEST_ROCK) {
    letter.swing = Math.sign(letter.swing) * FARTHEST_ROCK;
    letter.spin *= -0.2;
  }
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

type Laid = {
  readonly places: ReadonlyArray<Lying>;
  readonly glyphs: ReadonlyArray<Glyph>;
  // In pixels at the size the letters are drawn at.
  readonly width: number;
  readonly height: number;
};

const outlineAt = (character: string, size: number): Outline =>
  outlineOf(character).map(([x, y]) => [x * size, y * size]);

const layPlan = (plan: HeapPlan): Laid => {
  const air = plan.air ?? 0;
  const glyphs = plan.characters.map((character) => glyphOf(character));
  if ('tipped' in plan) {
    const row = layRow(
      plan.characters.map((character) => outlineAt(character, plan.size)),
      plan.tipped,
      air * plan.size,
    );
    return { ...row, glyphs };
  }
  const packedAt = plan.packedAt ?? plan.size;
  // How much larger the letters are drawn than they were packed.
  const scale = plan.size / packedAt;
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
  return {
    places: pile.places.map((place) => ({
      x: place.x * scale,
      middle: place.middle * scale,
      angle: place.angle,
    })),
    glyphs,
    width: plan.floorWidth,
    height: pile.height * scale,
  };
};

// How much room the letters of a plan take on their floor, in pixels.
export const heapExtent = (
  plan: HeapPlan,
): { readonly width: number; readonly height: number } => {
  const { width, height } = layPlan(plan);
  return { width, height };
};

// Lay a heap in an element, whose bottom edge is the floor.
export const createHeap = (
  element: HTMLElement,
  plan: HeapPlan,
): LetterHeap => {
  const { places, glyphs, height } = layPlan(plan);
  const random = seededRandom(plan.characters.length * 31 + 7);
  element.replaceChildren();
  element.style.fontSize = `${plan.size}px`;
  const letters = glyphs.flatMap((glyph, index): Array<HeapLetter> => {
    const place = places[index];
    if (!place) {
      return [];
    }
    const middleX = (plan.offset ?? 0) + place.x;
    const middleHeight = place.middle;
    const angular =
      2 * Math.PI * ROCKS_PER_SECOND * (1 + ROCK_SPREAD * (random() - 0.5));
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
        restAngle: place.angle / RADIANS,
        swing: 0,
        middleX,
        middleHeight,
        outline: outlineAt(plan.characters[index] ?? '', plan.size),
        stiffness: angular * angular,
        damping: 2 * ROCK_DAMPING_RATIO * angular,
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
    height,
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

// A pointer that passes rocks the letters near it, the way it rocks a word
// that stands loosely. A press makes them hop as well.
export const pushHeapAt = (heap: LetterHeap, push: Push): void => {
  if (prefersReducedMotion() || push.speed === 0) {
    return;
  }
  const bounds = heap.element.getBoundingClientRect();
  const reach = heap.size * 0.95;
  let pushed = false;
  for (const letter of heap.letters) {
    const distance = Math.hypot(
      letter.middleX - (push.clientX - bounds.left),
      letter.middleHeight - (bounds.bottom - push.clientY),
    );
    if (distance < reach && !letter.flight) {
      const near = 1 - distance / reach;
      letter.spin = clamp(
        letter.spin + clamp(push.speed, -2, 2) * PUSH_PER_SPEED * near,
        -FASTEST_ROCK,
        FASTEST_ROCK,
      );
      if (push.pressed && letter.y === 0) {
        letter.fallSpeed = -(90 + 150 * near);
      }
      pushed = true;
    }
  }
  if (pushed) {
    wake(heap);
  }
};
