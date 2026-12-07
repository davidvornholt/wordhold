import { useEffect, useRef, useState } from 'react';
import { dropDownWindow } from '../../../shared/letters/entrance';
import { StandingWord } from '../../../shared/letters/standing-word';
import { useIsNarrow } from '../../../shared/letters/use-is-narrow';
import type { EntryStanding } from './vocabulary-schedule-status';

// The words a list can open with: those of them in the window drop onto
// their lines. Their letters are built at once, and until then nothing of
// them is seen, so none is shown, taken away and dropped. Every other word
// stands as text until its row comes near the window.
const OPENING_WORDS = 24;

// Asked once the word is on the page (dropDownWindow).
const dropWhereSeen = (word: HTMLElement) =>
  dropDownWindow(word.getBoundingClientRect(), globalThis.innerHeight);

// A word up to this long stands in single letters, on a phone and
// elsewhere. A longer one is a phrase, which is set as text so it can wrap.
const STANDS_UP_TO_NARROW = 15;
const STANDS_UP_TO_WIDE = 28;

// Letters are built for the rows within this distance of the window, so a
// list of several hundred words opens as fast as a short one.
const BUILD_MARGIN = '800px 0px';

// The size of a word in a list, and of a phrase set as text in its place.
const wordSize = 'text-[1.625rem] sm:text-[1.875rem]';
const phraseClass =
  '-mb-[0.25em] hyphens-auto font-word text-[1.25rem] leading-[1.15] sm:text-[1.375rem]';

// Whether the element has come near the window. It stays true afterwards.
const useNearWindow = (initially: boolean) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(initially);
  useEffect(() => {
    const element = ref.current;
    if (near || element === null) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
        }
      },
      { rootMargin: BUILD_MARGIN },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);
  return [ref, near] as const;
};

type VocabularyEntryWordProps = {
  readonly text: string;
  readonly lang: string;
  readonly standing: EntryStanding;
  // Where the word is in its list, counted from zero.
  readonly position: number;
};

// A word in a list, standing on its row's line as firmly as it is
// remembered, in outlines while it is not learned. Until its row comes near
// the window, the same word is plain text in the same letters and room.
export const VocabularyEntryWord = ({
  text,
  lang,
  standing,
  position,
}: VocabularyEntryWordProps) => {
  const narrow = useIsNarrow();
  const opening = position < OPENING_WORDS;
  const [ref, near] = useNearWindow(opening);
  if ([...text].length > (narrow ? STANDS_UP_TO_NARROW : STANDS_UP_TO_WIDE)) {
    return (
      <span className={phraseClass} lang={lang}>
        {text}
      </span>
    );
  }
  return (
    <span className={`inline-flex items-end ${wordSize}`} ref={ref}>
      {near ? (
        <StandingWord
          className="cursor-pointer!"
          compact={true}
          entrance={opening ? dropWhereSeen : undefined}
          hold={standing.hold}
          hollow={standing.hollow}
          lang={lang}
          text={text}
        />
      ) : (
        <span className="word cursor-pointer!" lang={lang}>
          <span
            className={
              standing.hollow
                ? 'letter-hollow tracking-[-0.028em]'
                : 'tracking-[-0.028em]'
            }
          >
            {text}
          </span>
        </span>
      )}
    </span>
  );
};
