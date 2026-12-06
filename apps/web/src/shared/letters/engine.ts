// The frame loop of the standing letters. A body is anything made of
// letters that can move: a word, a toppled row, the letters that fall. The loop
// runs only while a body moves and stops when the last one has come to rest,
// so a page of standing words costs nothing.

export type Body = {
  awake: boolean;
  // Advance the body by a time step in seconds.
  readonly step: (seconds: number) => void;
  readonly paint: () => void;
  readonly isResting: () => boolean;
  // Jump to the end of every motion still under way.
  readonly rest: () => void;
};

// Pixels per second squared. Letters fall fast: they are small and near.
export const GRAVITY = 7000;

const MILLISECONDS = 1000;
const SHORTEST_FRAME = 0.001;
const LONGEST_FRAME = 0.034;
// A spring as stiff as a locked word needs steps this short to stay stable.
const SUB_STEP = 0.005;

const active: Array<Body> = [];
let running = false;
let lastFrame = 0;

export const prefersReducedMotion = (): boolean =>
  typeof globalThis.matchMedia === 'function' &&
  globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;

const frame = (now: number): void => {
  const elapsed = Math.max(
    SHORTEST_FRAME,
    Math.min(LONGEST_FRAME, (now - lastFrame) / MILLISECONDS),
  );
  const steps = Math.ceil(elapsed / SUB_STEP);
  lastFrame = now;
  for (const body of active) {
    for (let step = 0; step < steps; step += 1) {
      body.step(elapsed / steps);
    }
    body.paint();
  }
  for (let index = active.length - 1; index >= 0; index -= 1) {
    const body = active[index];
    if (body?.isResting()) {
      body.awake = false;
      active.splice(index, 1);
    }
  }
  if (active.length > 0) {
    requestAnimationFrame(frame);
  } else {
    running = false;
  }
};

// Set a body moving. Under reduced motion it jumps to its end instead.
export const wake = (body: Body): void => {
  if (prefersReducedMotion()) {
    body.rest();
    return;
  }
  if (!body.awake) {
    body.awake = true;
    active.push(body);
  }
  if (!running) {
    running = true;
    lastFrame = performance.now();
    requestAnimationFrame(frame);
  }
};

// Take a body out of the loop, as when its element leaves the page.
export const retire = (body: Body): void => {
  const index = active.indexOf(body);
  if (index >= 0) {
    active.splice(index, 1);
  }
  body.awake = false;
};

export const isEngineIdle = (): boolean => !running;
