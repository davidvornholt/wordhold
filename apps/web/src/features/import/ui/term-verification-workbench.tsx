import type { ReactNode } from 'react';
import { countNoun } from '../../../shared/format/count';
import { ActionLink } from '../../../shared/ui/action-link';
import type { BatchReviewSession } from '../schemas/batch-review-search';
import type { NotesReading } from '../services/repository';
import { ExtractionRecovery } from './extraction-recovery';
import type { TermDraft } from './term-draft-rows';
import { TermReviewForm } from './term-review-form';
import { VerificationPage } from './verification-page';

const submitLabel = (
  termCount: number,
  batchSession: BatchReviewSession | null,
  lastPage: boolean,
): string => {
  const action =
    termCount === 0
      ? 'Seite abschließen'
      : `${countNoun(termCount, 'Begriff', 'Begriffe')} eintragen`;
  return batchSession !== null && !lastPage ? `${action} und weiter` : action;
};

const draftsFrom = (reading: NotesReading): ReadonlyArray<TermDraft> =>
  reading.notes.terms.map(({ term, definition, confidence }) => ({
    term,
    definition,
    confidence,
  }));

type TermVerificationWorkbenchProps = {
  readonly backControl: ReactNode;
  readonly courseName: string;
  // What went wrong with the last save or reading, or null.
  readonly error: string | null;
  readonly courseId: string;
  readonly verified: boolean;
  readonly reading: NotesReading | null;
  readonly readingRevision: number;
  readonly existingTerms: ReadonlyArray<string>;
  readonly batchSession: BatchReviewSession | null;
  readonly batchIsLastPage: boolean;
  readonly busy: boolean;
  readonly retrying: boolean;
  readonly pageImageSource: string;
  readonly onRetryReading: () => void;
  readonly onSubmit: (
    terms: ReadonlyArray<{
      readonly term: string;
      readonly definition: string;
    }>,
  ) => void;
};

// The photographed notes beside the terms read from them, so each line can
// be checked against the handwriting before it joins the subject.
export const TermVerificationWorkbench = ({
  backControl,
  courseName,
  error,
  courseId,
  verified,
  reading,
  readingRevision,
  existingTerms,
  batchSession,
  batchIsLastPage,
  busy,
  retrying,
  pageImageSource,
  onRetryReading,
  onSubmit,
}: TermVerificationWorkbenchProps) => (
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
    error={error}
    image={{ alt: 'Fotografierte Notizen', src: pageImageSource }}
    title={`${courseName}: Notizen überprüfen`}
  >
    {verified ? (
      <div className="flex flex-col items-start gap-3">
        <p className="text-muted-foreground">
          Die Begriffe dieser Seite sind schon eingetragen.
        </p>
        <ActionLink enter={true} params={{ courseId }} to="/courses/$courseId">
          Zum Fach
        </ActionLink>
      </div>
    ) : null}
    {!verified && reading === null ? (
      <ExtractionRecovery
        disabled={busy}
        message="Die Notizen wurden noch nicht ausgelesen oder das Auslesen ist fehlgeschlagen."
        onRetry={onRetryReading}
        retrying={retrying}
      />
    ) : null}
    {/* A blurred or dark photo can read as empty; reading it again is
        offered beside typing the terms by hand. */}
    {!verified && reading?.notes.terms.length === 0 ? (
      <ExtractionRecovery
        beside={true}
        disabled={busy}
        message="Auf dem Foto wurden keine Begriffe erkannt. Lies es noch einmal aus oder trage die Begriffe selbst ein."
        onRetry={onRetryReading}
        retrying={retrying}
      />
    ) : null}
    {!verified && reading !== null ? (
      <TermReviewForm
        busy={busy}
        existingTerms={existingTerms}
        initialTerms={draftsFrom(reading)}
        key={readingRevision}
        onSubmit={onSubmit}
        submitLabel={(termCount) =>
          submitLabel(termCount, batchSession, batchIsLastPage)
        }
      />
    ) : null}
  </VerificationPage>
);
