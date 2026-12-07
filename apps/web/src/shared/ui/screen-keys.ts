// Enter presses the screen's key. A screen marks at most one action as its
// key (Button and ActionLink, `enter`). Where the keyboard is already in a
// control, Enter belongs to that control: a field submits its form, a
// button or link is pressed, a text area takes a new line.
//
// Escape takes the screen's way back (BackLink). It gives way to whatever
// else Escape would close or drop, and it never takes along something that
// was entered: it does nothing while a field of the screen holds text,
// while the keyboard is in a choice, and while the screen says that
// something on it is unfinished (`data-unfinished`).

const OWN_ENTER =
  'a, button, input, select, textarea, summary, [contenteditable]';

// What takes a choice rather than text. Whether a choice was changed
// cannot be seen from outside, so Escape does nothing while the keyboard is
// in one.
const CHOSEN_IN = 'input, select, [contenteditable]';

// The inputs that take no text.
const NOT_WRITTEN = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

// What Escape closes or drops itself, or what would be lost by leaving: a
// dialog, a unit that is being moved in a list, which only says so through
// these attributes, and whatever a screen marks as unfinished, such as a
// running recording.
const HOLDS_ESCAPE =
  'dialog[open], [aria-roledescription="sortable"][aria-pressed="true"], [data-unfinished]';

const keyOf = (scope: ParentNode): HTMLElement | null =>
  scope.querySelector<HTMLElement>(
    '[data-enter-key]:not(:disabled):not([aria-disabled="true"])',
  );

// Whether the key was pressed once and alone, and nothing has taken it yet.
const isPlain = (event: KeyboardEvent): boolean =>
  !(
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey
  );

const pressKey = (event: KeyboardEvent): void => {
  if (event.target instanceof Element && event.target.closest(OWN_ENTER)) {
    return;
  }
  // An open dialog covers the screen, so only a key inside it counts.
  const dialog = document.querySelector('dialog[open]');
  const key = keyOf(dialog ?? document);
  if (key) {
    event.preventDefault();
    key.click();
  }
};

type Written = HTMLInputElement | HTMLTextAreaElement;

const isWritten = (field: Element): field is Written =>
  field instanceof HTMLTextAreaElement ||
  (field instanceof HTMLInputElement && !NOT_WRITTEN.has(field.type));

// Whether a field shows text that can still be changed. Text that was only
// filled in for the learner counts too, because nothing tells it from text
// they typed.
const holdsText = (field: Written): boolean =>
  field.value !== '' &&
  !(field.disabled || field.readOnly) &&
  field.getClientRects().length > 0;

// Whether leaving would take along something that was entered: text in any
// field of the screen, wherever the keyboard is, or a choice the keyboard
// is in.
const holdsEntry = (target: EventTarget | null): boolean => {
  const written = [...document.querySelectorAll('input, textarea')].filter(
    isWritten,
  );
  if (written.some(holdsText)) {
    return true;
  }
  const field = target instanceof Element ? target.closest(CHOSEN_IN) : null;
  return field !== null && !isWritten(field);
};

const goBack = (event: KeyboardEvent): void => {
  if (document.querySelector(HOLDS_ESCAPE) || holdsEntry(event.target)) {
    return;
  }
  const back = document.querySelector<HTMLElement>('[data-back-link]');
  if (back) {
    event.preventDefault();
    back.click();
  }
};

const onKeyDown = (event: KeyboardEvent): void => {
  if (!isPlain(event)) {
    return;
  }
  if (event.key === 'Enter') {
    pressKey(event);
  } else if (event.key === 'Escape') {
    goBack(event);
  }
};

// Listen for both keys on the document. Returns how to stop.
export const listenForScreenKeys = (): (() => void) => {
  document.addEventListener('keydown', onKeyDown);
  return () => document.removeEventListener('keydown', onKeyDown);
};
