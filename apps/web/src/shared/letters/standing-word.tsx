import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Hold } from './hold';
import { whenLettersReady } from './metrics';
import { makePushable } from './pointer';
import { drawShelfIn } from './shelf-rule';
import { useIsNarrow } from './use-is-narrow';
import type { WordBody } from './word';
import { createWord, removeWord } from './word';
import type { DropIn } from './word-moves';
import {
  dropWordIn,
  fillLetters,
  hollowLetters,
  pushWordAt,
  setHold,
} from './word-moves';

type StandingWordProps = {
  readonly text: string;
  // How firmly the word stands. When it changes, the letters swing over.
  readonly hold: Hold;
  readonly lang?: string | undefined;
  // A word set small, where fewer kinds of letters show a lean.
  readonly compact?: boolean;
  // A word that is not known yet: its letters are outlines, which fill
  // once it is.
  readonly hollow?: boolean;
  // How the letters come in when the word is first shown: they drop onto
  // the rule. Without it they stand at once. Where that depends on where
  // the word is on the page, it is asked for once the word is there.
  readonly entrance?:
    | DropIn
    | ((word: HTMLElement) => DropIn | undefined)
    | undefined;
  readonly className?: string | undefined;
  // The text is given to assistive technology by something else nearby.
  readonly silent?: boolean;
  // Called with the word once its letters stand, and with nothing when they
  // are taken down. For whoever moves the letters itself.
  readonly onStand?: ((word: WordBody | undefined) => void) | undefined;
};

const Letters = ({
  text,
  hold,
  lang,
  compact = false,
  hollow = false,
  entrance,
  className,
  silent = false,
  onStand,
}: StandingWordProps) => {
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const lettersRef = useRef<HTMLSpanElement>(null);
  const bodyRef = useRef<WordBody | undefined>(undefined);
  const [built, setBuilt] = useState(false);

  const entranceOf = useEffectEvent((outer: HTMLElement) =>
    typeof entrance === 'function' ? entrance(outer) : entrance,
  );
  const stand = useEffectEvent((element: HTMLElement, drop?: DropIn) => {
    const word = createWord(element, text, hold, { compact });
    if (hollow) {
      hollowLetters(word, () => true);
    }
    if (drop) {
      dropWordIn(word, drop);
      drawShelfIn(element, drop, word.letters.length);
    }
    onStand?.(word);
    return word;
  });
  const takeDown = useEffectEvent((word: WordBody) => {
    onStand?.(undefined);
    removeWord(word);
  });

  useEffect(() => {
    const outer = wrapperRef.current;
    const element = lettersRef.current;
    if (!(outer && element)) {
      return;
    }
    let live = true;
    let undoPush: (() => void) | undefined;
    // Asked as the word comes onto the page, where the text that keeps the
    // letters' room says where it is. The letters may be built much later,
    // once the typeface has loaded, when the page may have been scrolled.
    const drop = entranceOf(outer);
    whenLettersReady(text, () => {
      if (!live) {
        return;
      }
      const word = stand(element, drop);
      bodyRef.current = word;
      undoPush = makePushable(outer, ({ clientX, speed }) =>
        pushWordAt(word, clientX, speed),
      );
      // In the same step as the letters, so no frame shows them beside the
      // text that kept their room.
      flushSync(() => setBuilt(true));
    });
    return () => {
      live = false;
      undoPush?.();
      if (bodyRef.current) {
        takeDown(bodyRef.current);
        bodyRef.current = undefined;
      }
    };
  }, [text]);

  useEffect(() => {
    const word = bodyRef.current;
    if (word && word.hold !== hold) {
      setHold(word, hold);
    }
  }, [hold]);

  useEffect(() => {
    const word = bodyRef.current;
    if (!word) {
      return;
    }
    const drawn = word.letters.some((letter) => letter.hollow);
    if (hollow && !drawn) {
      hollowLetters(word, () => true);
    } else if (!hollow && drawn) {
      fillLetters(word);
    }
  }, [hollow]);

  return (
    <span
      className={className === undefined ? 'word' : `word ${className}`}
      // A shelf draws its rule once the letters are built (shelf in
      // styles.css).
      data-unbuilt={built ? undefined : ''}
      lang={lang}
      ref={wrapperRef}
    >
      {silent ? null : <span className="sr-only">{text}</span>}
      {built ? null : (
        <span aria-hidden="true" className="word-ghost">
          {text}
        </span>
      )}
      <span aria-hidden="true" className="word-letters" ref={lettersRef} />
    </span>
  );
};

// A word set from single letters that stand on whatever it is placed on.
// How firmly they stand is the word's hold. The font size is inherited.
export const StandingWord = (props: StandingWordProps) => (
  <Letters key={useIsNarrow() ? 'narrow' : 'wide'} {...props} />
);
