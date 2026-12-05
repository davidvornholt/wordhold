import type { CSSProperties, ReactNode } from 'react';
import { useLayoutEffect, useState } from 'react';
import type { Hold } from './hold';
import { fitWidth } from './line-size';
import { lettersLoaded, whenLettersReady } from './metrics';
import { useIsNarrow } from './use-is-narrow';

export type FittedWord = {
  readonly text: string;
  readonly hold: Hold;
};

// A letter is about this wide on average, for the time before the typeface
// has loaded and the words are measured.
const ESTIMATED_LETTER = 0.56;
// The room a shelf takes beside its word, estimated likewise.
const ESTIMATED_EXTRA = 0.15;

// How wide each word stands alone, in em, before the typeface has loaded.
const estimate = (word: FittedWord): number =>
  word.text.length * ESTIMATED_LETTER + ESTIMATED_EXTRA;

const sum = (widths: ReadonlyArray<number>): number =>
  widths.reduce((total, width) => total + width, 0);

type Fit = 'together' | 'each';

// How much room the words need in em: side by side, or the widest alone.
const useWordsWidth = (words: ReadonlyArray<FittedWord>, fit: Fit): number => {
  const narrow = useIsNarrow();
  const key = `${narrow}\n${words.map((word) => `${word.hold}:${word.text}`).join('\n')}`;
  const [measured, setMeasured] = useState<
    { readonly key: string; readonly widths: ReadonlyArray<number> } | undefined
  >(undefined);

  // Measured before the page is painted where the typeface is loaded, so a
  // line that is typed on never shows a guessed size for a moment.
  useLayoutEffect(() => {
    let live = true;
    const [, ...lines] = key.split('\n');
    const parsed = lines.map((line): FittedWord => {
      const colon = line.indexOf(':');
      return {
        hold: line.slice(0, colon) as Hold,
        text: line.slice(colon + 1),
      };
    });
    const text = parsed.map((word) => word.text).join('');
    const measure = () => {
      if (live) {
        setMeasured({
          key,
          widths: parsed.map((word) => fitWidth(word.text, word.hold)),
        });
      }
    };
    if (lettersLoaded(text)) {
      measure();
    } else {
      whenLettersReady(text, measure);
    }
    return () => {
      live = false;
    };
  }, [key]);

  const widths = measured?.key === key ? measured.widths : words.map(estimate);
  return fit === 'together' ? sum(widths) : Math.max(0, ...widths);
};

type WordFitProps = {
  readonly words: ReadonlyArray<FittedWord>;
  // 'together': the words stand side by side on one line. 'each': every
  // word may take a line of its own, so only the widest has to fit.
  readonly fit?: Fit;
  readonly as?: 'div' | 'li' | 'span';
  // Sets the largest size of the letters as --word-max, the smallest, if
  // any, as --word-min, and as --word-pad what else takes room on the line.
  readonly className?: string;
  readonly children: ReactNode;
};

// Standing words set as large as their limit allows and smaller only where
// they would not fit the line. A word never shrinks because of what it
// says. The line is as wide as the nearest size container (`@container`)
// around this element, which whoever uses it provides.
export const WordFit = ({
  words,
  fit = 'together',
  as: Tag = 'div',
  className,
  children,
}: WordFitProps) => {
  const width = useWordsWidth(words, fit);
  return (
    <Tag
      className={className === undefined ? 'word-fit' : `word-fit ${className}`}
      // The width of these words is data the stylesheet cannot know.
      style={{ '--word-em': width.toFixed(3) } as CSSProperties}
    >
      {children}
    </Tag>
  );
};
