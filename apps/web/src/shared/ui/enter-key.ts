// Enter presses the screen's key. A screen marks at most one action as its
// key (Button and ActionLink, `enter`). Where the keyboard is already in a
// control, Enter belongs to that control: a field submits its form, a
// button or link is pressed, a text area takes a new line.

const OWN_ENTER =
  'a, button, input, select, textarea, summary, [contenteditable]';

const keyOf = (scope: ParentNode): HTMLElement | null =>
  scope.querySelector<HTMLElement>(
    '[data-enter-key]:not(:disabled):not([aria-disabled="true"])',
  );

const onKeyDown = (event: KeyboardEvent): void => {
  if (
    event.key !== 'Enter' ||
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey
  ) {
    return;
  }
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

// Listen for Enter on the document. Returns how to stop.
export const listenForEnterKey = (): (() => void) => {
  document.addEventListener('keydown', onKeyDown);
  return () => document.removeEventListener('keydown', onKeyDown);
};
