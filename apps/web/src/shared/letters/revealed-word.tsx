import type { RefObject } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Fall } from './fall';
import { whenLettersReady } from './metrics';
import { keptLetters, revealMissed, standMissed } from './reveal';
import { useIsNarrow } from './use-is-narrow';
import type { WordBody } from './word';
import { removeWord } from './word';

type RevealedWordProps = {
  // What was typed, or nothing when the card was given up.
  readonly typed: string;
  readonly right: string;
  readonly lang?: string | undefined;
  // Where the letters that were wrong fall, if anywhere.
  readonly fall: (() => Fall | undefined) | undefined;
};

type LettersProps = RevealedWordProps & {
  // Whether the answer has given way already. It does so once.
  readonly playedRef: RefObject<boolean>;
};

const Letters = ({ typed, right, lang, fall, playedRef }: LettersProps) => {
  const lettersRef = useRef<HTMLSpanElement>(null);
  const [built, setBuilt] = useState(false);

  const reveal = useEffectEvent((element: HTMLElement): WordBody => {
    const line = element.closest<HTMLElement>('.word-fit');
    if (playedRef.current || !line) {
      return standMissed(element, right, 'firm', keptLetters(typed, right));
    }
    playedRef.current = true;
    return revealMissed({
      element,
      line,
      typed,
      right,
      hold: 'firm',
      fall: fall?.(),
    });
  });

  useEffect(() => {
    const element = lettersRef.current;
    if (!element) {
      return;
    }
    let live = true;
    let word: WordBody | undefined;
    whenLettersReady(`${typed}${right}`, () => {
      if (live) {
        word = reveal(element);
        // In the same step as the letters, so no frame shows them beside
        // the text that kept their room.
        flushSync(() => setBuilt(true));
      }
    });
    return () => {
      live = false;
      if (word) {
        removeWord(word);
      }
    };
  }, [typed, right]);

  return (
    <span aria-hidden="true" className="word" data-answer-word="" lang={lang}>
      {built ? null : <span className="word-ghost">{right}</span>}
      <span className="word-letters" ref={lettersRef} />
    </span>
  );
};

// The right word standing where a missed answer was typed. The typed
// letters that were wrong fall, those that were right move to their places,
// and the missing ones drop in hollow. It is drawn for the eye only: what it
// says is given to assistive technology by whoever shows it.
export const RevealedWord = (props: RevealedWordProps) => {
  const playedRef = useRef(false);
  return (
    <Letters
      key={useIsNarrow() ? 'narrow' : 'wide'}
      {...props}
      playedRef={playedRef}
    />
  );
};
