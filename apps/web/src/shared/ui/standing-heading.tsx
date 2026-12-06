import { useEffect, useRef } from 'react';
import { dropInTurn } from '../letters/entrance';
import { StandingWord } from '../letters/standing-word';
import { WordFit } from '../letters/word-fit';

const wordBreaks = /\s+/u;

const size =
  '[--word-max:2.75rem] sm:[--word-max:clamp(3.875rem,12.5svh,6.5rem)]';

// The heading of a step that says everything is done, set the way the start
// page says it: each word stands on a shelf of its own in letters that
// hold, and drops in after the one before. Like ManagedHeading it takes the
// focus when the step appears, so the step announces itself.
export const StandingHeading = ({ text }: { readonly text: string }) => {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const focusTask = globalThis.setTimeout(() => headingRef.current?.focus());
    return () => globalThis.clearTimeout(focusTask);
  }, []);

  const words = text
    .split(wordBreaks)
    .filter((word) => word !== '')
    .map((word, position) => ({ id: `${position}:${word}`, position, word }));
  return (
    <h2 className="@container outline-none" ref={headingRef} tabIndex={-1}>
      <span className="sr-only">{text}</span>
      <WordFit
        as="span"
        className={`flex flex-wrap items-end gap-x-[0.22em] gap-y-[0.38em] pt-[0.26em] ${size}`}
        fit="each"
        words={words.map(({ word }) => ({ text: word, hold: 'held' }))}
      >
        {words.map(({ id, position, word }) => (
          <span
            aria-hidden="true"
            className="shelf inline-flex items-end ps-[0.03em] pe-[0.1em]"
            key={id}
          >
            <StandingWord
              entrance={dropInTurn(position)}
              hold="held"
              silent={true}
              text={word}
            />
          </span>
        ))}
      </WordFit>
    </h2>
  );
};
