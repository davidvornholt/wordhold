import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';
import { lettersLoaded, whenLettersReady } from './metrics';
import { layGaps } from './typed-gaps';
import { useIsNarrow } from './use-is-narrow';
import { useTypedCaret } from './use-typed-caret';

type TypedLineProps = {
  // What is typed in the field.
  readonly text: string;
  // The field it is typed in, which lies over this, and whether it takes
  // input.
  readonly fieldRef: RefObject<HTMLElement | null>;
  readonly disabled: boolean;
};

const Typed = ({ text, fieldRef, disabled }: TypedLineProps) => {
  const drawnRef = useRef<HTMLSpanElement>(null);
  const coverRef = useRef<HTMLSpanElement>(null);
  const caretRef = useRef<HTMLSpanElement>(null);
  useTypedCaret({ fieldRef, drawnRef, caretRef, text, disabled });

  // Before the browser paints what was typed, so the rule is never seen to
  // run through a tail.
  useLayoutEffect(() => {
    const drawn = drawnRef.current;
    const cover = coverRef.current;
    if (!(drawn && cover)) {
      return;
    }
    if (lettersLoaded(text)) {
      layGaps(drawn, cover);
      return;
    }
    let live = true;
    whenLettersReady(text, () => {
      if (live) {
        layGaps(drawn, cover);
      }
    });
    return () => {
      live = false;
    };
  }, [text]);

  return (
    <span
      aria-hidden="true"
      className="word-line-stand typed-line pointer-events-none select-none"
    >
      <span className="word">
        <span className="typed-gaps" ref={coverRef} />
        <span className="typed-text" ref={drawnRef}>
          {text}
        </span>
        <span className="typed-caret" ref={caretRef} />
      </span>
    </span>
  );
};

// What is typed on a word line, drawn as a standing word is: its letters
// stand on the rule, the rule gives way around their tails (tail-gap in
// letters.css), and the cursor stands on the rule with them. A field draws
// its text and its cursor where it pleases, a pixel off the rule and through
// it, and cannot say where it draws a letter. So the field lies over this
// with its own text and cursor unseen, and still takes every key, click and
// selection. The letters are narrower on a phone, where their tails hang
// elsewhere, so the line is laid again when the window becomes one.
export const TypedLine = (props: TypedLineProps) => (
  <Typed key={useIsNarrow() ? 'narrow' : 'wide'} {...props} />
);
