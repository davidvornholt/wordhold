import type { ReactNode, RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';
import { lettersLoaded, whenLettersReady } from './metrics';
import { layGaps } from './typed-gaps';
import { useIsNarrow } from './use-is-narrow';
import { useTypedCaret } from './use-typed-caret';

type DrawnProps = {
  readonly text: string;
  readonly drawnRef: RefObject<HTMLSpanElement | null>;
  // The cursor, where the line takes input.
  readonly children?: ReactNode;
};

// A text set as a word on a word line: its letters stand on the rule, and
// the rule gives way around their tails. A line that holds a text is marked
// as the word that sinks when its card moves on (sink.ts).
const Drawn = ({ text, drawnRef, children }: DrawnProps) => {
  const coverRef = useRef<HTMLSpanElement>(null);

  // Before the browser paints the text, so the rule is never seen to run
  // through a tail.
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
  }, [text, drawnRef]);

  return (
    <span
      aria-hidden="true"
      className="word-line-stand typed-line pointer-events-none select-none"
      data-answer-word={text === '' ? undefined : ''}
    >
      <span className="word">
        <span className="typed-gaps" ref={coverRef} />
        <span className="typed-text" ref={drawnRef}>
          {text}
        </span>
        {children}
      </span>
    </span>
  );
};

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
  const caretRef = useRef<HTMLSpanElement>(null);
  useTypedCaret({ fieldRef, drawnRef, caretRef, text, disabled });
  return (
    <Drawn drawnRef={drawnRef} text={text}>
      <span className="typed-caret" ref={caretRef} />
    </Drawn>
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

const Kept = ({ text }: { readonly text: string }) => (
  <Drawn drawnRef={useRef<HTMLSpanElement>(null)} text={text} />
);

// What was typed on a word line, kept on it once the line takes no more
// input. It is drawn by the same means as while it was typed, so no letter
// of it can stand elsewhere than it did. Letters the engine builds are
// spaced by what it measured, which is a fraction of a pixel off a
// browser's own spacing between some pairs and several pixels off after
// every space.
export const TypedWord = ({ text }: { readonly text: string }) => (
  <Kept key={useIsNarrow() ? 'narrow' : 'wide'} text={text} />
);
