import type { ReactNode } from 'react';
import { countNoun } from '../../../shared/format/count';
import { Shelf, StandingSheet } from './sheet-shelf';
import { sheetCaptionClass, shelfRowClass } from './sheet-shelf-styles';

type ImportSessionPage = {
  readonly id: string;
  readonly pageNumber: number | null;
  readonly position: number;
  readonly status: 'awaiting_verification' | 'verified';
  readonly extractionReady: boolean;
};

type ImportSessionStackProps = {
  // The day the batch was photographed, as it is written: "24.8.2026".
  readonly capturedOn: string;
  readonly pages: ReadonlyArray<ImportSessionPage>;
  readonly pageImageSource: (page: ImportSessionPage) => string;
  readonly reviewOrder: 'page_number' | 'scan';
  // The way into the review, or why there is none yet.
  readonly reviewAction: ReactNode;
};

const pendingPageLabel = (pendingCount: number) => {
  if (pendingCount === 0) {
    return 'Alle Seiten sind geprüft.';
  }
  return `${countNoun(pendingCount, 'Seite ist', 'Seiten sind')} noch offen.`;
};

// Where a page stands, in words. A checked page is said quietly, since
// nothing is left to do with it.
const PageStatus = ({ page }: { readonly page: ImportSessionPage }) => {
  if (page.status === 'verified') {
    return <p className="text-muted-foreground">Geprüft</p>;
  }
  return (
    <p className="font-[650]">
      {page.extractionReady ? 'Bereit zum Prüfen' : 'Auslesen fehlgeschlagen'}
    </p>
  );
};

// One batch of photographed pages: what is still open, the way into the
// review, and the pages as sheets on a shelf in the order they are checked.
// A page that is still to check is tipped; a checked one stands straight.
export const ImportSessionStack = ({
  capturedOn,
  pages,
  pageImageSource,
  reviewOrder,
  reviewAction,
}: ImportSessionStackProps) => {
  const pendingCount = pages.filter(
    (page) => page.status === 'awaiting_verification',
  ).length;

  return (
    <>
      <p className="max-w-[44em] text-muted-foreground sm:text-[1.0625rem]">
        Import vom {capturedOn}. {pendingPageLabel(pendingCount)}
      </p>
      <div className="flex">{reviewAction}</div>
      <section className="flex flex-col gap-3 pt-3">
        <div className="flex flex-wrap items-baseline gap-x-4">
          <h2 className="font-display text-[1.375rem] sm:text-2xl">
            Seiten im Stapel
          </h2>
          <p className="text-muted-foreground sm:text-[1.0625rem]">
            {reviewOrder === 'page_number'
              ? 'Nach erkannten Buchseiten sortiert.'
              : 'In Scanreihenfolge sortiert.'}
          </p>
        </div>
        <ol className={shelfRowClass}>
          {pages.map((page, index) => (
            <li className="flex min-w-0 flex-col" key={page.id}>
              <StandingSheet
                index={index}
                marked={
                  page.status === 'awaiting_verification' &&
                  !page.extractionReady
                }
                src={pageImageSource(page)}
                upright={page.status === 'verified'}
              />
              <Shelf />
              <div className={sheetCaptionClass}>
                <p className="font-[650] text-lg">
                  {reviewOrder === 'page_number' && page.pageNumber !== null
                    ? `Buchseite ${page.pageNumber}`
                    : `Scan ${page.position + 1}`}
                </p>
                <PageStatus page={page} />
              </div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
};
