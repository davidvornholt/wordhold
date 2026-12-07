import { useEffect, useRef, useState } from 'react';
import { whenLettersReady } from '../letters/metrics';
import { makePushable } from '../letters/pointer';
import { useIsNarrow } from '../letters/use-is-narrow';
import type { WordBody } from '../letters/word';
import { createWord, removeWord, standWhereDrawn } from '../letters/word';
import { hopWord, pushWordAt } from '../letters/word-moves';

const name = 'Wordhold';

const Letters = () => {
  const reachRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const lettersRef = useRef<HTMLSpanElement>(null);
  const [standing, setStanding] = useState(false);

  useEffect(() => {
    const reach = reachRef.current;
    const text = textRef.current?.firstChild;
    const element = lettersRef.current;
    if (!(reach && text && element)) {
      return;
    }
    // A click on the link around the name arrives at the link, not at the
    // name inside it, when it is made with the keyboard.
    const link = reach.closest('a') ?? reach;
    let live = true;
    let word: WordBody | undefined;
    let undoPush: (() => void) | undefined;
    // The name sways away from the side it was clicked on.
    const hop = (event: MouseEvent) => {
      const { left, width } = reach.getBoundingClientRect();
      if (word) {
        hopWord(word, event.clientX > left + width / 2 ? -1 : 1);
      }
    };
    whenLettersReady(name, () => {
      if (!live) {
        return;
      }
      const stood = createWord(element, name, 'mark');
      standWhereDrawn(stood, text);
      word = stood;
      undoPush = makePushable(reach, ({ clientX, speed }) =>
        pushWordAt(stood, clientX, speed),
      );
      link.addEventListener('click', hop);
      setStanding(true);
    });
    return () => {
      live = false;
      undoPush?.();
      link.removeEventListener('click', hop);
      if (word) {
        removeWord(word);
      }
    };
  }, []);

  return (
    // The pointer reaches the letters from anywhere on the link.
    <span className="inline-flex min-h-11 items-end pb-1" ref={reachRef}>
      {/* The name and its letters share one place and one baseline. */}
      <span className="inline-grid items-baseline">
        <span
          className={`col-start-1 row-start-1 ${standing ? 'opacity-0' : ''}`}
          ref={textRef}
        >
          {name}
        </span>
        <span
          aria-hidden="true"
          className="word-letters relative col-start-1 row-start-1 leading-[0.66] tracking-normal"
          ref={lettersRef}
        />
      </span>
    </span>
  );
};

// The name of the app in the top bar, set in the letters every standing
// word is set in. It stands straight and never moves on its own; a pointer
// that passes over it or presses it rocks its letters, a click makes the
// whole name hop, and it settles straight again. Until the letters stand,
// and for assistive technology always, the name is plain text, which keeps
// its place and stays there unseen, so nothing moves when the letters take
// over.
export const Wordmark = () => (
  <Letters key={useIsNarrow() ? 'narrow' : 'wide'} />
);
