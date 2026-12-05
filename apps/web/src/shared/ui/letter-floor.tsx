import { useEffect, useRef, useState } from 'react';
import { keepPlans, type PlannedHeap, planHeaps } from '../letters/heap-plan';
import { LetterHeap } from '../letters/letter-heap';
import { looseLetters } from '../letters/loose-letters';
import { whenLettersReady } from '../letters/metrics';
import { hashSeed } from '../letters/random';
import { useIsNarrow } from '../letters/use-is-narrow';

// One letter lies for every word, up to as many as can be taken in at a
// glance.
const MOST_LETTERS = 40;
// Seconds after the page opened before the letters pour in.
const POUR_DELAY = 0.3;
// Up to this many letters lie side by side, and up to this many in a row or
// two, which takes less room than a heap.
const A_PAIR = 2;
const FEW_LETTERS = 6;

// The room above the rule. A phone gives a heap the height its letters
// need, which is known once they are laid.
const roomClass = (letters: number): string => {
  if (letters === 0) {
    return 'h-0';
  }
  if (letters <= A_PAIR) {
    return 'h-14 sm:h-16';
  }
  return letters <= FEW_LETTERS ? 'h-21 sm:h-24' : 'h-21 sm:h-36';
};

type LetterFloorProps = {
  // Names the place, so its letters lie the same way every time.
  readonly name: string;
  // How many words lie loose here.
  readonly loose: number;
  // The language the letters are taken from.
  readonly language: string;
};

// The floor of a page: a rule across the whole window. What is not learned
// yet lies on it as a heap of loose letters, one for each word, so a place
// that is learned has a clear floor. The heap says nothing that can be
// read; the page says in words how many there are.
export const LetterFloor = ({ name, loose, language }: LetterFloorProps) => {
  const roomRef = useRef<HTMLDivElement>(null);
  const narrow = useIsNarrow();
  const [planned, setPlanned] = useState<ReadonlyMap<string, PlannedHeap>>(
    () => new Map(),
  );
  const letters = Math.min(loose, MOST_LETTERS);

  useEffect(() => {
    const room = roomRef.current;
    if (!room || letters === 0) {
      return;
    }
    const seed = hashSeed(name);
    const characters = looseLetters(language, letters, seed);
    let live = true;
    let observer: ResizeObserver | undefined;
    const plan = () => {
      if (!live) {
        return;
      }
      const next = planHeaps(
        [{ id: name, seed, characters, width: room.clientWidth }],
        { height: room.clientHeight, narrow },
      );
      setPlanned((before) => keepPlans(before, next));
    };
    whenLettersReady(characters.join(''), () => {
      if (!live) {
        return;
      }
      plan();
      observer = new ResizeObserver(plan);
      observer.observe(room);
    });
    return () => {
      live = false;
      observer?.disconnect();
    };
  }, [name, letters, language, narrow]);

  const heap = letters === 0 ? undefined : planned.get(name);
  return (
    <div>
      <div
        className={roomClass(letters)}
        ref={roomRef}
        // biome-ignore lint/nursery/noInlineStyles: On a phone the room is as high as these letters lie, which the stylesheet cannot know.
        style={
          narrow && heap && letters > A_PAIR
            ? { blockSize: heap.room }
            : undefined
        }
      >
        <LetterHeap
          className="h-full"
          plan={heap?.plan}
          pour={heap ? { delay: POUR_DELAY, ceiling: heap.ceiling } : undefined}
        />
      </div>
      <div aria-hidden="true" className="floor" />
    </div>
  );
};
