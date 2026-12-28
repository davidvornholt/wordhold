import type { RefObject } from 'react';
import { useLayoutEffect } from 'react';

type AnswerFieldElement = HTMLInputElement | HTMLTextAreaElement;

// Where the cursor stood in a focused field as the field left the page.
export type Cursor = {
  readonly start: number | null;
  readonly end: number | null;
  readonly direction: 'forward' | 'backward' | 'none' | null;
};

// Hands the focus and the cursor from a field to the one that takes its
// place. When a phone is turned, a phrase that stood on one line may have to
// wrap, which takes another element, and the browser drops the focus with
// the old one: the keyboard would close and the next letters would be lost.
export const useCursorHandover = (
  fieldRef: RefObject<AnswerFieldElement | null>,
  cursorRef: RefObject<Cursor | null>,
): void => {
  useLayoutEffect(() => {
    const field = fieldRef.current;
    const cursor = cursorRef.current;
    cursorRef.current = null;
    if (field && cursor) {
      field.focus({ preventScroll: true });
      field.setSelectionRange(
        cursor.start,
        cursor.end,
        cursor.direction ?? undefined,
      );
    }
    // React runs this before it takes the old field out of the page, and
    // before the new field's effect above.
    return () => {
      if (field && field === document.activeElement) {
        cursorRef.current = {
          start: field.selectionStart,
          end: field.selectionEnd,
          direction: field.selectionDirection,
        };
      }
    };
  }, [fieldRef, cursorRef]);
};
