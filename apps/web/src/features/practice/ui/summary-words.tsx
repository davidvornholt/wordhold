import { formatReturn } from '../../../shared/dates/learning-date';
import type { Stood } from '../../../shared/letters/rise';
import { StandingWords } from '../../../shared/ui/standing-words';
import { type PractisedWord, practisedHold } from '../services/practised-words';

const outcomeLabel = (word: PractisedWord): string | null => {
  if (!word.correct) {
    return 'noch nicht sicher';
  }
  return word.missed ? 'nach Fehler richtig' : null;
};

const Caption = ({
  word,
  timeZone,
}: {
  readonly word: PractisedWord;
  readonly timeZone: string;
}) => {
  const outcome = outcomeLabel(word);
  return (
    <>
      {outcome === null ? null : (
        <>
          <span className="font-[650] text-foreground">{outcome}</span>
          <span> · </span>
        </>
      )}
      {word.dueAt === null ? (
        'kein weiterer Termin'
      ) : (
        <>
          kommt{' '}
          <time dateTime={word.dueAt.toISOString()}>
            {formatReturn(word.dueAt, timeZone)}
          </time>{' '}
          wieder
        </>
      )}
    </>
  );
};

type SummaryWordsProps = {
  readonly words: ReadonlyArray<PractisedWord>;
  readonly timeZone: string;
  // Where the words stood on the shelf of practised words, by entry.
  readonly risingFrom: ReadonlyMap<string, Stood>;
};

// What the sitting was about: its words, each as firmly as it now stands,
// with when it comes back.
export const SummaryWords = ({
  words,
  timeZone,
  risingFrom,
}: SummaryWordsProps) => {
  const now = new Date();
  return (
    <StandingWords
      label="Geübt"
      risingFrom={risingFrom}
      words={words.map((word) => ({
        id: word.entryId,
        text: word.text,
        language: word.language,
        hold: practisedHold(word, now),
        caption: <Caption timeZone={timeZone} word={word} />,
      }))}
    />
  );
};
