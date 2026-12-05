import { useEffect, useRef } from 'react';
import { dropInTurn } from '../../../shared/letters/entrance';
import { pourDelay } from '../../../shared/letters/heap-plan';
import { LetterHeap } from '../../../shared/letters/letter-heap';
import { StandingWord } from '../../../shared/letters/standing-word';
import { useIdleRock } from '../../../shared/letters/use-idle-rock';
import { useLooseHeap } from '../../../shared/letters/use-loose-heap';
import type { WordBody } from '../../../shared/letters/word';
import { WordFit } from '../../../shared/letters/word-fit';
import { pushWord } from '../../../shared/letters/word-moves';

// What Wordhold is for, as the one word that stands here: to keep a word.
const kept = 'behalten';
// What lies beside it are the letters of a word that did not hold.
const lost = 'vergessen';
const lostSeed = 7;

// How hard the word is shaken when signing in did not work.
const shake = 1;

const wordSize = '[--word-max:6rem] sm:[--word-max:min(18rem,27svh)]';

type HoldSceneProps = {
  // Signing in is under way: the word locks into place.
  readonly holding: boolean;
  // How often signing in has failed. Each failure shakes the word.
  readonly failures: number;
};

// The idea of Wordhold, shown rather than explained: a word holds when its
// letters stay together. One word stands on the floor that runs across the
// window, still loosely, and rocks when the pointer passes. Beside it lie
// the letters of a word that fell apart. While signing in is under way the
// standing word locks. It says nothing that the page does not also say in
// text, so it is hidden from assistive technology.
export const HoldScene = ({ holding, failures }: HoldSceneProps) => {
  const report = useIdleRock();
  const wordRef = useRef<WordBody | undefined>(undefined);
  const { placeRef, planned, narrow } = useLooseHeap(lost, lostSeed);

  useEffect(() => {
    if (failures > 0 && wordRef.current) {
      pushWord(wordRef.current, shake);
    }
  }, [failures]);

  return (
    <div aria-hidden="true">
      <div className="flex flex-col sm:flex-row sm:items-end sm:gap-x-[4%]">
        <div className="@container min-w-0 sm:flex-[0_1_70%]">
          <WordFit
            className={`flex items-end ${wordSize}`}
            words={[{ text: kept, hold: 'shaky' }]}
          >
            <span className="max-sm:shelf inline-flex items-end ps-[0.03em] pe-[0.1em]">
              <StandingWord
                entrance={dropInTurn(0)}
                hold={holding ? 'held' : 'shaky'}
                lang="de"
                onStand={(word) => {
                  wordRef.current = word;
                  report(kept, word);
                }}
                silent={true}
                text={kept}
              />
            </span>
          </WordFit>
        </div>
        <div
          className="h-21 min-w-0 sm:h-[min(11rem,20svh)] sm:flex-1"
          ref={placeRef}
          // biome-ignore lint/nursery/noInlineStyles: On a phone the room is as high as these letters lie, which the stylesheet cannot know.
          style={narrow && planned ? { blockSize: planned.room } : undefined}
        >
          <LetterHeap
            className="h-full"
            plan={planned?.plan}
            pour={
              planned
                ? { delay: pourDelay(1), ceiling: planned.ceiling }
                : undefined
            }
          />
        </div>
      </div>
      <div className="floor" />
    </div>
  );
};
