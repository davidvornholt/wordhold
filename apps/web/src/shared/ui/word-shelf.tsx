import { type RefObject, useId } from 'react';
import { SHELF_DROP } from '../letters/entrance';
import type { Hold } from '../letters/hold';
import { StandingWord } from '../letters/standing-word';

// A word of this sitting that is done, as it stands on the shelf.
export type ShelfWord = {
  readonly id: string;
  readonly text: string;
  readonly language: string | undefined;
  readonly hold: Hold;
};

type WordShelfProps = {
  // What the words on the shelf have in common: "Geübt".
  readonly label: string;
  readonly words: ReadonlyArray<ShelfWord>;
  // The list, for whoever needs to know where its words stand
  // (shelfPlaces).
  readonly listRef: RefObject<HTMLUListElement | null>;
};

// The words of this sitting that are done, small on a shelf under the
// floor, each standing as firmly as it is now remembered. The newest comes
// last. Once the shelf is full, the oldest leave on the left.
export const WordShelf = ({ label, words, listRef }: WordShelfProps) => {
  const labelId = useId();
  return (
    // The shelf runs on past each of its words, so a tail at the end of a
    // word takes no more of it than the tail's own gap.
    <div className="shelf flex items-end gap-5 pt-6 [--tail-ends:0] sm:gap-7">
      <p className="eyebrow pb-1.5 text-sm" id={labelId}>
        {label}
      </p>
      <ul
        aria-labelledby={labelId}
        className="flex min-h-4 min-w-0 flex-1 items-end justify-end gap-x-5 overflow-x-clip text-[1.375rem] sm:gap-x-7"
        ref={listRef}
      >
        {words.map((word, position) => (
          <li
            className={`flex shrink-0 ${position === words.length - 1 ? 'me-auto' : ''}`}
            data-shelf-word={word.id}
            key={word.id}
          >
            <StandingWord
              compact={true}
              entrance={SHELF_DROP}
              hold={word.hold}
              lang={word.language}
              text={word.text}
            />
          </li>
        ))}
      </ul>
    </div>
  );
};
