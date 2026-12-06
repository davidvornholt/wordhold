import { type ReactNode, useId } from 'react';
import {
  linkedRowClass,
  rowListClass,
  sectionHeadingClass,
  sectionTextClass,
} from '../../../shared/ui/page-styles';
import { maximumBookNameLength } from '../../../shared/vocabulary/book-name';
import {
  type CourseBook,
  type CourseOutline,
  unitsByBook,
} from '../schemas/course-units';
import { bookTaken } from './book-names';
import { NameDialog } from './name-dialog';
import { bookSummary } from './progress-status';

type BookSectionProps = {
  readonly outline: CourseOutline;
  readonly renderBookLink: (book: CourseBook) => ReactNode;
  // Creates the book and opens its page.
  readonly createBook: (name: string) => Promise<void>;
};

// The language's books in order, each a row that opens the book. Each
// book's own page holds its words and units and is where the book is renamed
// or divided into units.
export const BookSection = ({
  outline,
  renderBookLink,
  createBook,
}: BookSectionProps) => {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-4">
        <h2 className={sectionHeadingClass} id={headingId}>
          Bücher
        </h2>
        <NameDialog
          conflict={(name) => bookTaken(outline.books, name)}
          description={
            <p className="text-muted-foreground">
              Vokabeln kommen direkt ins Buch. Einheiten legst du auf der Seite
              des Buchs an, wenn es welche hat.
            </p>
          }
          failedMessage="Das Buch wurde nicht angelegt. Versuche es noch einmal."
          label="Name des Buchs"
          maxLength={maximumBookNameLength}
          openLabel="Neues Buch"
          pendingLabel="Buch wird angelegt …"
          placeholder="z. B. Harry Potter"
          save={createBook}
          submitLabel="Buch anlegen"
          title="Neues Buch"
        />
      </div>
      {outline.books.length === 0 ? (
        <p className={sectionTextClass}>
          Für diese Sprache gibt es noch keine Bücher. Lege eines an, zum
          Beispiel für einen Roman oder ein Lehrbuch, oder fotografiere eine
          Vokabelseite und gib beim Prüfen an, aus welchem Buch sie stammt.
        </p>
      ) : (
        <ul className={rowListClass}>
          {unitsByBook(outline.books, outline.units).map(({ book, units }) => (
            <li
              className={`${linkedRowClass} flex flex-col gap-0.5 py-3.5`}
              key={book.id}
            >
              {renderBookLink(book)}
              <span className="text-muted-foreground">
                {bookSummary(book, units)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
