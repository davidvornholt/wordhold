import type { AnswerDirection } from '@wordhold/db/schema/directions';
import { type Ref, useMemo } from 'react';
import { countNoun } from '../../../shared/format/count';
import type { VocabularyEntry } from '../schemas/course-units';
import { matchesFilter } from './vocabulary-filter-logic';

type VocabularyListIntroProps = {
  readonly entries: ReadonlyArray<VocabularyEntry>;
  readonly enabledDirections: ReadonlyArray<AnswerDirection>;
  // The line takes focus once a word's row or a selection is gone.
  readonly ref: Ref<HTMLParagraphElement>;
};

// The line under the list's title: how many words the course has, how many
// of them are due, and what the boxes before the words are for.
export const VocabularyListIntro = ({
  entries,
  enabledDirections,
  ref,
}: VocabularyListIntroProps) => {
  const now = useMemo(() => new Date(), []);
  const due = entries.filter((entry) =>
    matchesFilter(entry, enabledDirections, 'due', now),
  ).length;
  return (
    <p
      className="max-w-[44em] text-base text-muted-foreground focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-3 sm:text-[1.0625rem]"
      ref={ref}
      tabIndex={-1}
    >
      {countNoun(entries.length, 'Vokabel', 'Vokabeln')}
      {due > 0 ? `, ${due} davon fällig` : ''}. Hake an, was du gezielt üben
      möchtest.
    </p>
  );
};
