import { TITLE_DROP } from '../letters/entrance';
import { StandingWord } from '../letters/standing-word';
import { useIsNarrow } from '../letters/use-is-narrow';
import { WordFit } from '../letters/word-fit';
import type { DropIn } from '../letters/word-moves';

const wordBreaks = /\s+/u;
// A title up to this long stands on one shelf, on a phone and elsewhere.
// A longer one stands word by word, so it can take a second line.
const ONE_SHELF_NARROW = 16;
const ONE_SHELF_WIDE = 34;
// Beyond this a title is read, not looked at, and is set as text.
const MOST_STANDING_LETTERS = 40;
const MOST_STANDING_WORDS = 6;

// A title that stands whole fits one shelf up to this many letters, set
// smaller where it has to be.
const WHOLE_NARROW = 22;
const WHOLE_WIDE = 40;

type Standing = 'words' | 'whole';

// The pieces a title stands in, or null where it is set as text.
const standingPieces = (
  text: string,
  narrow: boolean,
  standing: Standing,
): ReadonlyArray<string> | null => {
  const words = text.split(wordBreaks).filter((piece) => piece !== '');
  const letters = [...text].length;
  if (standing === 'whole') {
    return letters <= (narrow ? WHOLE_NARROW : WHOLE_WIDE)
      ? [words.join(' ')]
      : null;
  }
  if (letters > MOST_STANDING_LETTERS || words.length > MOST_STANDING_WORDS) {
    return null;
  }
  return letters <= (narrow ? ONE_SHELF_NARROW : ONE_SHELF_WIDE)
    ? [words.join(' ')]
    : words;
};

type StandingTitleProps = {
  readonly as: 'h1' | 'h2';
  readonly text: string;
  readonly id?: string;
  readonly lang?: string | undefined;
  // The largest size of the standing letters, as classes that set
  // --word-max.
  readonly wordSize: string;
  // The type the title is set in where it is text.
  readonly textSize: string;
  // The title is a sentence or runs on, so it is text however short.
  readonly asText?: boolean;
  // 'words': a title too long for one shelf stands word by word, as large
  // as a short one. 'whole': it stands on one shelf, smaller if need be,
  // and is text where even that does not fit.
  readonly standing?: Standing;
  // How the standing letters come onto their shelf.
  readonly entrance?: DropIn;
};

// What a page or a card is about. A word or a short phrase stands on a
// shelf in letters that hold; a sentence, a definition or a long phrase is
// text. The standing letters are as large as the line allows, up to their
// limit.
export const StandingTitle = ({
  as: Tag,
  text,
  id,
  lang,
  wordSize,
  textSize,
  asText = false,
  standing = 'words',
  entrance = TITLE_DROP,
}: StandingTitleProps) => {
  const narrow = useIsNarrow();
  const pieces = asText ? null : standingPieces(text, narrow, standing);
  if (pieces === null) {
    return (
      <Tag
        className={`wrap-break-word max-w-[26em] hyphens-auto text-balance font-display ${textSize}`}
        id={id}
        lang={lang}
      >
        {text}
      </Tag>
    );
  }
  return (
    <Tag className="@container" id={id} lang={lang}>
      <span className="sr-only">{text}</span>
      <WordFit
        as="span"
        className={`flex flex-wrap items-end gap-x-[0.22em] gap-y-[0.38em] pt-[0.26em] ${wordSize}`}
        fit="each"
        words={pieces.map((piece) => ({ text: piece, hold: 'held' }))}
      >
        {pieces.map((piece, position) => (
          <span
            aria-hidden="true"
            className="shelf inline-flex items-end ps-[0.03em] pe-[0.1em]"
            // biome-ignore lint/suspicious/noArrayIndexKey: The pieces are the words of one title in order, and a word can occur twice, so its position is its identity.
            key={position}
          >
            <StandingWord
              entrance={entrance}
              hold="held"
              silent={true}
              text={piece}
            />
          </span>
        ))}
      </WordFit>
    </Tag>
  );
};
