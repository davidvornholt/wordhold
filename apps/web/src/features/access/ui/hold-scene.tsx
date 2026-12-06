import { useEffect, useRef } from 'react';
import { dropInTurn } from '../../../shared/letters/entrance';
import { StandingWord } from '../../../shared/letters/standing-word';
import { ToppledWord } from '../../../shared/letters/toppled-word';
import { useIdleRock } from '../../../shared/letters/use-idle-rock';
import { useToppledRow } from '../../../shared/letters/use-toppled-row';
import type { WordBody } from '../../../shared/letters/word';
import { WordFit } from '../../../shared/letters/word-fit';
import { pushWord } from '../../../shared/letters/word-moves';

// What Wordhold is for, as the one word that stands here: to keep a word.
const kept = 'behalten';
// Beside it lies a word that did not hold: it has fallen over, letter by
// letter, and can still be read.
const lost = 'vergessen';

// How hard the word is shaken when signing in did not work.
const shake = 1;
// Seconds after the page opened before the fallen word's letters pour in:
// once the standing word has landed.
const lostPourDelay = 0.44;

const wordSize = '[--word-max:6rem] sm:[--word-max:min(18rem,27svh)]';

type HoldSceneProps = {
  // Signing in is under way: the word locks into place.
  readonly holding: boolean;
  // How often signing in has failed. Each failure shakes the word.
  readonly failures: number;
};

// The idea of Wordhold, shown rather than explained: a word holds when its
// letters stay together. One word stands on the floor that runs across the
// window, still loosely, and rocks when the pointer passes. Beside it lies a
// word that did not hold and fell over. While signing in is under way the
// standing word locks. The page says in text what the scene shows, so the
// scene is hidden from assistive technology.
export const HoldScene = ({ holding, failures }: HoldSceneProps) => {
  const report = useIdleRock();
  const wordRef = useRef<WordBody | undefined>(undefined);
  const { placeRef, planned, narrow } = useToppledRow(lost);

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
          className="h-14 min-w-0 sm:h-[min(11rem,20svh)] sm:flex-1"
          ref={placeRef}
          // biome-ignore lint/nursery/noInlineStyles: On a phone the room is as high as these letters lie, which the stylesheet cannot know.
          style={narrow && planned ? { blockSize: planned.room } : undefined}
        >
          <ToppledWord
            className="h-full"
            plan={planned?.plan}
            pour={
              planned
                ? { delay: lostPourDelay, ceiling: planned.ceiling }
                : undefined
            }
          />
        </div>
      </div>
      <div className="floor" />
    </div>
  );
};
