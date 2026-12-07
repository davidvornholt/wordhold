import { type RefObject, useEffect, useLayoutEffect } from 'react';

type TypedCaret = {
  // The field the text is typed in.
  readonly fieldRef: RefObject<HTMLElement | null>;
  // The element the text is drawn in, and the word it is part of.
  readonly drawnRef: RefObject<HTMLElement | null>;
  // The cursor, which stands in that word.
  readonly caretRef: RefObject<HTMLElement | null>;
  // What the field holds and whether it takes input: the cursor is placed
  // again when either changes.
  readonly text: string;
  readonly disabled: boolean;
};

// The events after which the cursor of a field may stand elsewhere. A change
// of the selection is announced on the field in one browser and on the
// document in another.
const fieldEvents = [
  'focus',
  'blur',
  'input',
  'keydown',
  'keyup',
  'pointerdown',
  'pointerup',
  'scroll',
  'select',
  'selectionchange',
] as const;

// Where the cursor stands, from the start of the drawn text, in em.
const caretOffset = (drawn: HTMLElement, position: number): number => {
  const text = drawn.firstChild;
  const size = Number.parseFloat(getComputedStyle(drawn).fontSize);
  if (!(text && size > 0) || position === 0) {
    return 0;
  }
  const before = document.createRange();
  before.setStart(text, 0);
  before.setEnd(text, Math.min(position, text.textContent?.length ?? 0));
  return before.getBoundingClientRect().width / size;
};

// The cursor blinks while the field waits for input, stands still on an
// empty line that has lost the focus, so the line still says where to
// write, and is gone while a stretch of text is selected or the field takes
// no input.
const caretState = (field: HTMLInputElement): 'blinks' | 'waits' | 'gone' => {
  if (field.disabled) {
    return 'gone';
  }
  if (document.activeElement === field && document.hasFocus()) {
    return field.selectionStart === field.selectionEnd ? 'blinks' : 'gone';
  }
  return field.value === '' ? 'waits' : 'gone';
};

// Whether the cursor stands before the first letter of the line, after the
// last, or between two.
const caretPlace = (
  position: number,
  length: number,
): 'leads' | 'trails' | 'between' => {
  if (position === 0) {
    return 'leads';
  }
  return position === length ? 'trails' : 'between';
};

const place = (
  field: HTMLInputElement,
  drawn: HTMLElement,
  caret: HTMLElement,
): void => {
  const word = drawn.parentElement;
  const line = word?.parentElement;
  if (!(word && line)) {
    return;
  }
  // A text too long for the field scrolls in it, and the drawn text with it.
  word.style.translate = `${-field.scrollLeft}px`;
  line.toggleAttribute('data-scrolls', field.scrollWidth > field.clientWidth);
  const position = field.selectionStart ?? field.value.length;
  caret.style.setProperty(
    '--caret-at',
    `${caretOffset(drawn, position).toFixed(3)}em`,
  );
  caret.dataset.place = caretPlace(position, field.value.length);
  caret.dataset.caret = caretState(field);
  // A cursor that has just moved is seen at once.
  for (const blink of caret.getAnimations()) {
    blink.currentTime = 0;
  }
};

// A word line draws its own cursor (typed-caret in letters.css). This keeps
// it where the cursor of the field is, which is not drawn.
export const useTypedCaret = ({
  fieldRef,
  drawnRef,
  caretRef,
  text,
  disabled,
}: TypedCaret): void => {
  // Before the browser paints what was typed, so the cursor never lags.
  // biome-ignore lint/correctness/useExhaustiveDependencies: The text and whether the field takes input are not read here, but the cursor has to be placed again when they change.
  useLayoutEffect(() => {
    const field = fieldRef.current;
    const drawn = drawnRef.current;
    const caret = caretRef.current;
    if (field instanceof HTMLInputElement && drawn && caret) {
      place(field, drawn, caret);
    }
  }, [fieldRef, drawnRef, caretRef, text, disabled]);

  useEffect(() => {
    const field = fieldRef.current;
    const drawn = drawnRef.current;
    const caret = caretRef.current;
    if (!(field instanceof HTMLInputElement && drawn && caret)) {
      return;
    }
    // The browser moves the cursor after the event that asks for it.
    let frame = 0;
    const placeSoon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => place(field, drawn, caret));
    };
    for (const name of fieldEvents) {
      field.addEventListener(name, placeSoon);
    }
    document.addEventListener('selectionchange', placeSoon);
    // The window takes the focus from the field without the field losing it.
    window.addEventListener('focus', placeSoon);
    window.addEventListener('blur', placeSoon);
    window.addEventListener('resize', placeSoon);
    placeSoon();
    return () => {
      cancelAnimationFrame(frame);
      for (const name of fieldEvents) {
        field.removeEventListener(name, placeSoon);
      }
      document.removeEventListener('selectionchange', placeSoon);
      window.removeEventListener('focus', placeSoon);
      window.removeEventListener('blur', placeSoon);
      window.removeEventListener('resize', placeSoon);
    };
  }, [fieldRef, drawnRef, caretRef]);
};
