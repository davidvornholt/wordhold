// Passing over a word rocks it; a heap hops. One pair of listeners on the
// document serves every word and heap on the page.

type Push = (clientX: number, clientY: number, speed: number) => void;

const pushes = new WeakMap<Element, Push>();
const QUICK_ENOUGH = 140;
const TAP_SPEED = 1.6;

let listening = false;
let lastX = 0;
let lastTime = 0;

const pushUnder = (event: PointerEvent, speed: number): void => {
  if (!(event.target instanceof Element)) {
    return;
  }
  const element = event.target.closest('[data-pushable]');
  const push = element ? pushes.get(element) : undefined;
  push?.(event.clientX, event.clientY, speed);
};

const onMove = (event: PointerEvent): void => {
  const elapsed = event.timeStamp - lastTime;
  // Pixels per millisecond. A pointer that rested does not push.
  const speed =
    elapsed > 0 && elapsed < QUICK_ENOUGH
      ? (event.clientX - lastX) / elapsed
      : 0;
  lastX = event.clientX;
  lastTime = event.timeStamp;
  pushUnder(event, speed);
};

const onDown = (event: PointerEvent): void => {
  pushUnder(
    event,
    Math.round(event.clientX) % 2 === 1 ? TAP_SPEED : -TAP_SPEED,
  );
};

// Let the pointer push what stands in this element. Returns how to undo it.
export const makePushable = (
  element: HTMLElement,
  push: Push,
): (() => void) => {
  pushes.set(element, push);
  element.dataset.pushable = '';
  if (!listening) {
    listening = true;
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerdown', onDown, { passive: true });
  }
  return () => {
    pushes.delete(element);
    delete element.dataset.pushable;
  };
};
