import { type ReactNode, useState } from 'react';
import { countNoun } from '../../../shared/format/count';
import { Button } from '../../../shared/ui/button';
import { LetterFloor } from '../../../shared/ui/letter-floor';
import {
  actionRowClass,
  bodyTextClass,
  pageSummaryClass,
} from '../../../shared/ui/page-styles';
import {
  type CourseBook,
  type CourseOutline,
  courseTotals,
} from '../schemas/course-units';
import { BookSection } from './book-section';
import { EntryDialog } from './entry-dialog';

type CourseOverviewProps = {
  // Names the course's heap of loose letters and the language they are
  // taken from.
  readonly heap: { readonly name: string; readonly language: string };
  // Null when the course is named after its language, which would otherwise
  // print the same entry twice under its own heading.
  readonly languageLabel: string | null;
  readonly outline: CourseOutline;
  // The page's key, or null when nothing is left to do for now.
  readonly primaryAction: ReactNode | null;
  // Null when the empty course already leads with importing as its key, so
  // the same link is not offered twice.
  readonly importAction: ReactNode | null;
  // Typing a word into any book or unit. Null while the course has no book
  // to put it in.
  readonly quickEntry: ReactNode | null;
  readonly vocabularyAction: ReactNode;
  // The course's tests, beside its books.
  readonly examSection: ReactNode;
  readonly renderBookLink: (book: CourseBook) => ReactNode;
  // Creates a book and opens its page.
  readonly createBook: (name: string) => Promise<void>;
};

const courseSummary = (
  languageLabel: string | null,
  totals: { readonly entries: number; readonly unintroduced: number },
): string =>
  [
    languageLabel,
    countNoun(totals.entries, 'Vokabel', 'Vokabeln'),
    totals.unintroduced === 0
      ? null
      : `${totals.unintroduced} noch kennenlernen`,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');

// The key leads to the most useful next work, and what is not learned yet
// lies on the floor under it. Below the floor stand the two ways further
// into the course: its books, and its tests. Book-specific alternatives
// remain on each book's page.
export const CourseOverview = ({
  heap,
  languageLabel,
  outline,
  primaryAction,
  importAction,
  quickEntry,
  vocabularyAction,
  examSection,
  renderBookLink,
  createBook,
}: CourseOverviewProps) => {
  const [adding, setAdding] = useState(false);
  const totals = courseTotals(outline);
  return (
    <>
      <p className={pageSummaryClass}>{courseSummary(languageLabel, totals)}</p>
      <div className={actionRowClass}>
        {primaryAction ?? (
          <p className="min-h-11 content-center font-[650]">
            Für jetzt geschafft
          </p>
        )}
        {quickEntry === null ? null : (
          <Button
            aria-haspopup="dialog"
            onClick={() => setAdding(true)}
            variant="quiet"
          >
            Vokabel eintragen
          </Button>
        )}
        {vocabularyAction}
        {importAction}
      </div>
      <EntryDialog
        onClose={() => setAdding(false)}
        open={adding && quickEntry !== null}
        title="Vokabeln eintragen"
      >
        {quickEntry}
      </EntryDialog>
      <LetterFloor
        language={heap.language}
        loose={totals.unintroduced}
        name={heap.name}
      />
      <div className={`grid gap-x-16 gap-y-10 lg:grid-cols-2 ${bodyTextClass}`}>
        <BookSection
          createBook={createBook}
          outline={outline}
          renderBookLink={renderBookLink}
        />
        {/* Stacked on a phone, the tests open with a rule of their own. */}
        <div className="max-lg:rule-top max-lg:pt-5">{examSection}</div>
      </div>
    </>
  );
};
