import type { ReactNode } from 'react';
import type { CourseNouns } from '../../../shared/directions';
import { countNoun } from '../../../shared/format/count';
import type { Stood } from '../../../shared/letters/rise';
import { ManagedHeading } from '../../../shared/ui/managed-heading';
import { roundHeadingClass } from '../../../shared/ui/round-styles';
import { StandingWords } from '../../../shared/ui/standing-words';
import { MET_HOLD, type MetWord } from '../services/met-words';

type LearnDoneProps = {
  readonly learned: number;
  readonly directionLabel: string | null;
  readonly nouns: CourseNouns;
  // The key that leads on to practising, and the links beside it.
  readonly controls: ReactNode;
  // The words just met, and where they stood on the shelf of met words when
  // the pass ended. Left out where nothing was met.
  readonly words?: ReadonlyArray<MetWord>;
  readonly risingFrom?: ReadonlyMap<string, Stood>;
};

const nothingMet: ReadonlyArray<MetWord> = [];
const nowhere: ReadonlyMap<string, Stood> = new Map();

const doneHeading = (
  learned: number,
  direction: string | null,
  nouns: CourseNouns,
): string => {
  if (learned === 0) {
    return `Keine neuen ${nouns.plural} zum Kennenlernen`;
  }
  const count = countNoun(learned, nouns.singular, nouns.plural);
  return direction === null
    ? `${count} kennengelernt`
    : `${count} für ${direction} kennengelernt`;
};

// The end of a learning pass: the key leads on to practising, and under it
// what was just met stands on its shelves, as loosely as a word stands that
// has not been practised yet. The key comes first so that it stays in reach
// on a phone after a full section of twenty words.
export const LearnDone = ({
  learned,
  directionLabel,
  nouns,
  controls,
  words = nothingMet,
  risingFrom = nowhere,
}: LearnDoneProps) => (
  <section className="flex flex-col gap-10 sm:gap-14">
    <div className="flex flex-col gap-1.5">
      <ManagedHeading className={roundHeadingClass}>
        {doneHeading(learned, directionLabel, nouns)}
      </ManagedHeading>
      {learned === 0 ? null : (
        <p className="text-muted-foreground">
          {directionLabel === null
            ? 'Du kannst jetzt üben.'
            : 'Diese Richtung ist jetzt zum Üben bereit.'}
        </p>
      )}
    </div>
    <div className="flex flex-wrap items-center gap-x-7 gap-y-2">
      {controls}
    </div>
    {words.length === 0 ? null : (
      <StandingWords
        label="Kennengelernt"
        risingFrom={risingFrom}
        words={words.map((word) => ({
          id: word.entryId,
          text: word.text,
          language: word.language,
          hold: MET_HOLD,
          caption: word.meaning,
        }))}
      />
    )}
  </section>
);
