import { GRAVITY, prefersReducedMotion } from './engine';
import type { Glyph } from './metrics';

// A flight: a letter thrown so that gravity lands it on its place after a
// set time. Its start is given relative to that place, in pixels.

export type Flight = {
  readonly fromX: number;
  readonly fromY: number;
  readonly fromAngle: number;
  readonly fromScale: number;
  readonly toAngle: number;
  readonly duration: number;
  readonly gravity: number;
  readonly launchSpeed: number;
  // The turning speed the letter lands with, so it rocks once it stands.
  readonly kick: number;
  // Below zero while the flight waits for its turn.
  elapsed: number;
  shown: boolean;
};

// A letter the engine moves: a letter of a word, of a toppled row, or one in
// flight.
export type Mover = {
  readonly element: HTMLElement;
  readonly glyph: Glyph;
  flight: Flight | undefined;
  x: number;
  y: number;
  fallSpeed: number;
  // Degrees per second.
  spin: number;
  // Which point the element is set to turn about: a foot or its middle.
  pivot: number;
};

export type FlightPlan = {
  readonly x: number;
  readonly y: number;
  readonly angle?: number;
  readonly scale?: number;
  readonly toAngle?: number;
  readonly duration: number;
  readonly delay?: number;
  readonly gravity?: number;
  readonly kick?: number;
  // Shown before its turn comes, as a letter that is already on the page is.
  readonly visible?: boolean;
};

export const MIDDLE_PIVOT = 9;

export const middleOrigin = (glyph: Glyph): string =>
  `${glyph.centerX.toFixed(3)}em calc(100% - ${glyph.centerY.toFixed(3)}em)`;

export const startFlight = (mover: Mover, plan: FlightPlan): void => {
  const gravity = plan.gravity ?? GRAVITY;
  const { duration } = plan;
  mover.flight = {
    fromX: plan.x,
    fromY: plan.y,
    fromAngle: plan.angle ?? 0,
    fromScale: plan.scale ?? 1,
    toAngle: plan.toAngle ?? 0,
    duration,
    gravity,
    launchSpeed: (-plan.y - 0.5 * gravity * duration * duration) / duration,
    kick: plan.kick ?? 0,
    elapsed: -(plan.delay ?? 0),
    shown: plan.visible === true,
  };
  if (plan.visible !== true && !prefersReducedMotion()) {
    mover.element.style.visibility = 'hidden';
  }
};

export const paintFlight = (mover: Mover, flight: Flight): void => {
  const time = Math.max(0, Math.min(flight.duration, flight.elapsed));
  const left = 1 - time / flight.duration;
  const x = flight.fromX * left;
  const y =
    flight.fromY +
    flight.launchSpeed * time +
    0.5 * flight.gravity * time * time;
  const angle =
    flight.toAngle + (flight.fromAngle - flight.toAngle) * left * left;
  const scale = 1 + (flight.fromScale - 1) * left;
  const { style } = mover.element;
  if (mover.pivot !== MIDDLE_PIVOT) {
    mover.pivot = MIDDLE_PIVOT;
    style.transformOrigin = middleOrigin(mover.glyph);
  }
  const grown = scale === 1 ? '' : ` scale(${scale.toFixed(3)})`;
  style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${angle.toFixed(2)}deg)${grown}`;
};

export const endFlight = (mover: Mover, flight: Flight): void => {
  mover.flight = undefined;
  mover.element.style.visibility = '';
  mover.x = 0;
  mover.y = 0;
  mover.fallSpeed = 0;
  mover.spin = flight.kick;
};

// Advance a flight. True once the letter has landed.
export const stepFlight = (
  mover: Mover,
  flight: Flight,
  seconds: number,
): boolean => {
  flight.elapsed += seconds;
  if (!flight.shown && flight.elapsed >= 0) {
    flight.shown = true;
    mover.element.style.visibility = '';
  }
  if (flight.elapsed < flight.duration) {
    return false;
  }
  endFlight(mover, flight);
  return true;
};
