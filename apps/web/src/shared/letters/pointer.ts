// Passing over a word or over loose letters rocks them, and so does a press.
// One pair of listeners on the document serves every word and every row of
// loose letters on the page.

export type Push = {
  readonly clientX: number;
  readonly clientY: number;
  // Pixels per millisecond the pointer moves at, to the right above zero. A
  // press pushes as hard as a quick pass.
  readonly speed: number;
  // The pointer was pressed here rather than passing.
  readonly pressed: boolean;
};

type Pushed = (push: Push) => void;

const pushes = new WeakMap<Element, Pushed>();
const QUICK_ENOUGH = 140;
const TAP_SPEED = 1.6;

let listening = false;
let lastX = 0;
let lastTime = 0;

const pushUnder = (
  event: PointerEvent,
  speed: number,
  pressed: boolean,
): void => {
  if (!(event.target instanceof Element)) {
    return;
  }
  const element = event.target.closest('[data-pushable]');
  const pushed = element ? pushes.get(element) : undefined;
  pushed?.({ clientX: event.clientX, clientY: event.clientY, speed, pressed });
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
  pushUnder(event, speed, false);
};

const onDown = (event: PointerEvent): void => {
  pushUnder(
    event,
    Math.round(event.clientX) % 2 === 1 ? TAP_SPEED : -TAP_SPEED,
    true,
  );
};

// Let the pointer push what stands in this element. Returns how to undo it.
export const makePushable = (
  element: HTMLElement,
  pushed: Pushed,
): (() => void) => {
  pushes.set(element, pushed);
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
