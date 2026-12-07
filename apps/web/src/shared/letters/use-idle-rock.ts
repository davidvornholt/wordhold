import { useCallback, useEffect, useRef } from 'react';
import { HOLDS } from './hold';
import { seededRandom } from './random';
import type { WordBody } from './word';
import { pushLetter } from './word-moves';

const EVERY_MILLISECONDS = 6500;

// Every few seconds one of the words that stand loosely rocks on its own,
// so a page nobody touches still shows which words do not hold yet. Returns
// what a standing word reports to with `onStand`, under a name of its own.
export const useIdleRock = (): ((
  id: string,
  word: WordBody | undefined,
) => void) => {
  const wordsRef = useRef(new Map<string, WordBody>());

  useEffect(() => {
    const random = seededRandom(4);
    let turn = 0;
    const timer = setInterval(() => {
      if (document.hidden) {
        return;
      }
      const loose = [...wordsRef.current.values()].filter(
        (candidate) => HOLDS[candidate.hold].gain > 0.5,
      );
      const word = loose[turn % Math.max(1, loose.length)];
      turn += 1;
      if (word) {
        pushLetter(
          word,
          Math.floor(random() * word.letters.length),
          (random() < 0.5 ? -1 : 1) * (75 + 45 * random()),
        );
      }
    }, EVERY_MILLISECONDS);
    return () => clearInterval(timer);
  }, []);

  return useCallback((id: string, word: WordBody | undefined) => {
    if (word) {
      wordsRef.current.set(id, word);
    } else {
      wordsRef.current.delete(id);
    }
  }, []);
};
