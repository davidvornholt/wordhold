// Two keys work on every screen, wherever the keyboard is.
//
// Enter presses the screen's key. A screen marks at most one action as its
// key (Button and ActionLink, `enter`). Where the keyboard is already in a
// control, Enter belongs to that control: a field submits its form, a
// button or link is pressed, a text area takes a new line.
//
// Escape takes the screen's way back (BackLink). It gives way to whatever
// else Escape would close or drop, and it never takes along something that
// was entered: in a field that holds text or a choice it does nothing.

const OWN_ENTER =
  'a, button, input, select, textarea, summary, [contenteditable]';

// What takes something the learner enters or chooses.
const ENTERED_IN = 'input, select, textarea, [contenteditable]';

// What Escape closes or drops itself: a dialog, and a unit that is being
// moved in a list, which only says so through these attributes.
const OWN_ESCAPE =
  'dialog[open], [aria-roledescription="sortable"][aria-pressed="true"]';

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

// Whether leaving from where the keyboard is would take nothing along: it
// is outside every field, or in a text field that is still empty.
const holdsNothing = (target: EventTarget | null): boolean => {
  const field = target instanceof Element ? target.closest(ENTERED_IN) : null;
  if (field === null) {
    return true;
  }
  return (
    (field instanceof HTMLInputElement ||
      field instanceof HTMLTextAreaElement) &&
    field.value === ''
  );
};

const goBack = (event: KeyboardEvent): void => {
  if (document.querySelector(OWN_ESCAPE) || !holdsNothing(event.target)) {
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
