import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { dropInTurn } from '../letters/entrance';
import type { Hold } from '../letters/hold';
import { riseFrom, type Stood } from '../letters/rise';
import { StandingWord } from '../letters/standing-word';
import type { WordBody } from '../letters/word';
import { WordFit } from '../letters/word-fit';

// A handful of words stands large, a long sitting's words smaller.
const FEW_WORDS = 5;
const SOME_WORDS = 12;

const sizeClass = (count: number): string => {
  if (count <= FEW_WORDS) {
    return '[--word-max:2.375rem] sm:[--word-max:clamp(3rem,11.2svh,5.75rem)]';
  }
  return count <= SOME_WORDS
    ? '[--word-max:1.875rem] sm:[--word-max:clamp(2.25rem,7.5svh,3.75rem)]'
    : '[--word-max:1.5rem] sm:[--word-max:2.25rem]';
};

// A word a sitting was about, as it stands once the sitting is over.
export type StoodWord = {
  readonly id: string;
  readonly text: string;
  readonly language: string | undefined;
  readonly hold: Hold;
  // What is said under the word, or null where it stands for itself.
  readonly caption: ReactNode | null;
};

type StandingWordsProps = {
  // What the words have in common, for assistive technology: "Geübt".
  readonly label: string;
  readonly words: ReadonlyArray<StoodWord>;
  // Where the words stood on the shelf of done words, by word. They rise
  // from there to their places; a word that did not stand there drops in.
  readonly risingFrom: ReadonlyMap<string, Stood>;
};

// What a sitting was about: its words, each on a shelf of its own, as
// firmly as it now stands, with a line under it.
export const StandingWords = ({
  label,
  words,
  risingFrom,
}: StandingWordsProps) => {
  const listRef = useRef<HTMLUListElement>(null);
  const bodiesRef = useRef(new Map<string, WordBody>());
  const size = sizeClass(words.length);

  // The words rise once, when the list opens. They are sized a moment
  // after they are first laid out, so the rise starts on the next frame and
  // the list is unseen until then.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || risingFrom.size === 0) {
      return;
    }
    list.style.visibility = 'hidden';
    const frame = requestAnimationFrame(() => {
      list.style.visibility = '';
      const shelves = list.querySelectorAll<HTMLElement>('[data-stood-word]');
      riseFrom(
        [...shelves].flatMap((element) => {
          const id = element.dataset.stoodWord ?? '';
          const from = risingFrom.get(id);
          const word = element.querySelector<HTMLElement>('.word');
          return from && word
            ? [{ element, word, from, body: () => bodiesRef.current.get(id) }]
            : [];
        }),
      );
    });
    return () => {
      cancelAnimationFrame(frame);
      list.style.visibility = '';
    };
  }, [risingFrom]);

  return (
    <ul
      aria-label={label}
      className="@container flex flex-wrap items-start gap-x-14 gap-y-8 sm:gap-y-10"
      ref={listRef}
    >
      {words.map((word, position) => (
        <WordFit
          as="li"
          className={`flex flex-col items-start ${size}`}
          key={word.id}
          words={[{ text: word.text, hold: 'shaky' }]}
        >
          <span
            className="shelf inline-flex items-end ps-[0.03em] pe-[0.1em]"
            data-stood-word={word.id}
          >
            <StandingWord
              entrance={
                risingFrom.has(word.id) ? undefined : dropInTurn(position)
              }
              hold={word.hold}
              lang={word.language}
              onStand={(body) => {
                if (body) {
                  bodiesRef.current.set(word.id, body);
                } else {
                  bodiesRef.current.delete(word.id);
                }
              }}
              text={word.text}
            />
          </span>
          {word.caption === null ? null : (
            <p className="mt-2 text-[0.9375rem] text-muted-foreground max-sm:text-sm">
              {word.caption}
            </p>
          )}
        </WordFit>
      ))}
    </ul>
  );
};
