import { TITLE_DROP } from '../letters/entrance';
import { StandingWord } from '../letters/standing-word';
import { useIsNarrow } from '../letters/use-is-narrow';
import { WordFit } from '../letters/word-fit';

const wordBreaks = /\s+/u;

// A title fits one shelf up to this many letters, set smaller where it has
// to be. A longer one is read, not looked at, and is set as text.
const MOST_NARROW = 22;
const MOST_WIDE = 40;

type StandingTitleProps = {
  readonly text: string;
  // The largest size of the standing letters, as classes that set
  // --word-max.
  readonly wordSize: string;
  // The type the title is set in where it is text.
  readonly textSize: string;
};

// What a page is about. A word or a short phrase stands on a shelf in
// letters that hold, as large as the line allows up to their limit; a long
// phrase is text.
export const StandingTitle = ({
  text,
  wordSize,
  textSize,
}: StandingTitleProps) => {
  const narrow = useIsNarrow();
  if ([...text].length > (narrow ? MOST_NARROW : MOST_WIDE)) {
    return (
      <h1
        className={`wrap-break-word max-w-[26em] hyphens-auto text-balance font-display ${textSize}`}
      >
        {text}
      </h1>
    );
  }
  const whole = text
    .split(wordBreaks)
    .filter((piece) => piece !== '')
    .join(' ');
  return (
    <h1 className="@container">
      <span className="sr-only">{text}</span>
      <WordFit
        as="span"
        className={`flex items-end pt-[0.26em] ${wordSize}`}
        fit="each"
        words={[{ text: whole, hold: 'held' }]}
      >
        <span
          aria-hidden="true"
          className="shelf inline-flex items-end ps-[0.03em] pe-[0.1em]"
        >
          <StandingWord
            entrance={TITLE_DROP}
            hold="held"
            silent={true}
            text={whole}
          />
        </span>
      </WordFit>
    </h1>
  );
};
