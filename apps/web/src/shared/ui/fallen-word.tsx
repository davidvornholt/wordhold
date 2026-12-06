import { useEffect, useRef } from 'react';
import { clearFall, createFall } from '../letters/fall';
import { whenLettersReady } from '../letters/metrics';
import { SHELF_FALL, shedWord } from '../letters/shed';
import { useIsNarrow } from '../letters/use-is-narrow';

// Room kept free at both ends of the floor, in pixels.
const FLOOR_MARGIN = 8;

type FallenWordProps = {
  // The word that falls. What happened is written beside the scene, so the
  // scene itself is hidden from assistive technology.
  readonly text: string;
};

const Scene = ({ text }: FallenWordProps) => {
  const lettersRef = useRef<HTMLSpanElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const floorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = lettersRef.current;
    const layer = layerRef.current;
    const floor = floorRef.current;
    if (!(element && layer && floor)) {
      return;
    }
    let live = true;
    const fall = createFall(layer, floor, FLOOR_MARGIN);
    whenLettersReady(text, () => {
      if (live) {
        shedWord({ element, text, fall, ...SHELF_FALL });
      }
    });
    return () => {
      live = false;
      clearFall(fall);
    };
  }, [text]);

  return (
    <div aria-hidden="true">
      {/* The shelf keeps the width of the word that stood on it. */}
      <span className="shelf inline-flex items-end ps-[0.03em] pe-[0.1em]">
        <span className="word">
          <span className="word-ghost">{text}</span>
          <span
            className="word-letters absolute bottom-0 left-0"
            ref={lettersRef}
          />
        </span>
      </span>
      <div className="relative mt-[1.05em]">
        <div
          className="pointer-events-none absolute inset-x-0 bottom-full h-0"
          ref={layerRef}
        />
        <div className="floor" ref={floorRef} />
      </div>
    </div>
  );
};

// Something that did not hold, said with the letters themselves: a word
// stands on its shelf, then its letters tip over and fall to the floor,
// which runs across the window. The shelf stays behind empty. Under reduced
// motion the letters lie on the floor at once. The size of the letters is
// the font size of whatever this is set in.
export const FallenWord = ({ text }: FallenWordProps) => (
  <Scene key={useIsNarrow() ? 'narrow' : 'wide'} text={text} />
);
