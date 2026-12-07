import type { ReactNode } from 'react';
import { countNoun } from '../../../shared/format/count';
import type { BatchReviewSession } from '../schemas/batch-review-search';
import type { BookSelectionData } from '../schemas/import-payload';
import type { Book, Unit, UnitEntry } from '../services/repository';
import { AudioRecovery } from './audio-recovery';
import type { DraftEntry } from './entry-row';
import { ExtractionRecovery } from './extraction-recovery';
import { VerificationPage } from './verification-page';
import { VerifyForm } from './verify-form';
import type { VerificationEntry } from './verify-form-selection';

type CompletedPage = {
  readonly imported: number | null;
};

type VerificationWorkbenchProps = {
  readonly backControl: ReactNode;
  readonly courseName: string;
  readonly batchIsLastPage: boolean;
  readonly batchSession: BatchReviewSession | null;
  readonly books: ReadonlyArray<Book>;
  readonly busy: boolean;
  readonly completed: CompletedPage | null;
  readonly error: string | null;
  readonly existingEntries: ReadonlyArray<UnitEntry>;
  readonly extractionKey: string | null;
  readonly generateExample: (
    targetText: string,
    nativeText: string,
  ) => Promise<{ readonly target: string; readonly native: string }>;
  readonly translateExample: (
    targetText: string,
  ) => Promise<{ readonly native: string }>;
  readonly initialEntries: ReadonlyArray<DraftEntry>;
  readonly initialUnitName: string | undefined;
  readonly onExtractionRetry: () => void;
  readonly onRetryAudio: () => void;
  readonly onSubmit: (
    book: BookSelectionData,
    entries: ReadonlyArray<VerificationEntry>,
  ) => void;
  readonly pageImageSource: string;
  readonly targetLabel: string;
  readonly units: ReadonlyArray<Unit>;
};

const formSubmitLabel = (
  entryCount: number,
  batchSession: BatchReviewSession | null,
  lastPage: boolean,
): string => {
  if (entryCount === 0) {
    return batchSession !== null && !lastPage
      ? 'Seite abschließen und weiter'
      : 'Seite abschließen';
  }
  return batchSession !== null && !lastPage
    ? `${countNoun(entryCount, 'Eintrag', 'Einträge')} importieren und weiter`
    : `${countNoun(entryCount, 'Eintrag', 'Einträge')} importieren`;
};

// The photographed vocabulary page beside the entries read from it. Once the
// page is imported, what happens with its pronunciation stands in the
// entries' place.
export const VerificationWorkbench = ({
  backControl,
  courseName,
  batchIsLastPage,
  batchSession,
  books,
  busy,
  completed,
  error,
  existingEntries,
  extractionKey,
  generateExample,
  translateExample,
  initialEntries,
  initialUnitName,
  onExtractionRetry,
  onRetryAudio,
  onSubmit,
  pageImageSource,
  targetLabel,
  units,
}: VerificationWorkbenchProps) => (
  <VerificationPage
    backControl={backControl}
    batch={
      batchSession === null
        ? null
        : {
            position: batchSession.position + 1,
            total: batchSession.pageIds.length,
          }
    }
    error={completed === null ? error : null}
    image={{ alt: 'Fotografierte Vokabelseite', src: pageImageSource }}
    title={`${courseName}: Seite überprüfen`}
  >
    {completed === null ? null : (
      <AudioRecovery
        busy={busy}
        error={error}
        imported={completed.imported}
        onRetry={onRetryAudio}
      />
    )}
    {completed === null && extractionKey === null ? (
      <ExtractionRecovery
        disabled={busy}
        message="Die Seite wurde noch nicht ausgelesen oder das Auslesen ist fehlgeschlagen."
        onRetry={onExtractionRetry}
        retrying={busy}
      />
    ) : null}
    {completed === null && extractionKey !== null ? (
      <VerifyForm
        books={books}
        busy={busy}
        existingEntries={existingEntries}
        generateExample={generateExample}
        initialEntries={initialEntries}
        initialUnitName={initialUnitName}
        key={extractionKey}
        onSubmit={onSubmit}
        submitLabel={(entryCount) =>
          formSubmitLabel(entryCount, batchSession, batchIsLastPage)
        }
        targetLabel={targetLabel}
        translateExample={translateExample}
        units={units}
      />
    ) : null}
  </VerificationPage>
);
