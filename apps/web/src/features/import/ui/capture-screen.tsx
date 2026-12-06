import { type ReactNode, type SubmitEventHandler, useRef } from 'react';
import { faultClass } from '../../../shared/ui/fault-styles';
import { PageLayout } from '../../../shared/ui/page-layout';
import {
  hasStoredUpload,
  maximumUploadBatchSize,
  photoLockNote,
  type QueuedPage,
} from '../services/upload-queue';
import { CaptureActions } from './capture-actions';
import { CaptureUploadQueue } from './capture-upload-queue';
import { useDroppedImages } from './use-dropped-images';
import { usePastedImages } from './use-pasted-images';

type CaptureScreenProps = {
  readonly backControl: ReactNode;
  readonly courseName: string;
  // A subject's notes are read as terms, a language's pages as vocabulary.
  readonly notes: boolean;
  readonly busy: boolean;
  readonly batchStarted: boolean;
  readonly error: string | null;
  readonly pages: ReadonlyArray<QueuedPage>;
  readonly onFilesSelected: (files: ReadonlyArray<File>) => void;
  readonly onRemove: (pageId: string) => void;
  readonly onRetry: (
    page: Extract<QueuedPage, { readonly stage: 'failed' }>,
  ) => Promise<void> | void;
  readonly onSubmit: SubmitEventHandler<HTMLFormElement>;
  readonly reviewAction: ReactNode;
};

const bodyText = 'max-w-[44em] text-muted-foreground sm:text-[1.0625rem]';

// From a photographed page to a batch that can be checked: the photos are
// chosen, taken, dropped or pasted, stand on a shelf as sheets while they
// are read, and the one key always names the next step.
export const CaptureScreen = ({
  backControl,
  courseName,
  notes,
  busy,
  batchStarted,
  error,
  pages,
  onFilesSelected,
  onRemove,
  onRetry,
  onSubmit,
  reviewAction,
}: CaptureScreenProps) => {
  const batchLocked = batchStarted || hasStoredUpload(pages);
  const lockNote = batchLocked ? photoLockNote(pages) : null;
  const acceptsPhotos =
    !(busy || batchLocked) && pages.length < maximumUploadBatchSize;
  usePastedImages(onFilesSelected, acceptsPhotos);
  const dragging = useDroppedImages(onFilesSelected, acceptsPhotos);
  const filesRef = useRef<HTMLInputElement>(null);
  return (
    <PageLayout
      backControl={backControl}
      title={
        notes
          ? `${courseName}: Notizen fotografieren`
          : `${courseName}: Seiten erfassen`
      }
    >
      <p className={bodyText}>
        {notes
          ? 'Bis zu zehn Fotos deiner Notizen. Wordhold liest jeden Begriff mit seiner Erklärung, auch von einem quer fotografierten Blatt. Danach prüfst du die erkannten Begriffe.'
          : 'Bis zu zehn Fotos von Vokabelseiten. Wordhold speichert und liest jede Seite einzeln. Danach prüfst du die erkannten Einträge.'}
      </p>
      <form
        aria-busy={busy}
        className="flex flex-col gap-5"
        onSubmit={onSubmit}
      >
        <div className="flex flex-col gap-1.5 empty:hidden">
          <CaptureActions
            acceptsPhotos={acceptsPhotos}
            busy={busy}
            filesRef={filesRef}
            onFilesSelected={onFilesSelected}
            reviewAction={reviewAction}
            waiting={pages.filter((page) => page.stage === 'waiting').length}
          />
          {acceptsPhotos ? (
            <p className="text-muted-foreground text-sm">
              Mehrere JPEG-, PNG- oder WebP-Dateien
              <span className="pointer-fine:inline hidden">
                , auch hierher gezogen oder mit Strg + V eingefügt
              </span>
            </p>
          ) : null}
        </div>
        {lockNote === null ? null : (
          <p
            className={`max-w-[44em] sm:text-[1.0625rem] ${
              pages.some((page) => page.stage === 'failed')
                ? ''
                : 'text-muted-foreground'
            }`}
            role="status"
          >
            {lockNote}
          </p>
        )}
        {error === null ? null : (
          <p className={faultClass} role="alert">
            {error}
          </p>
        )}
        <div className="pt-3">
          <CaptureUploadQueue
            busy={busy}
            dragging={dragging}
            onPick={acceptsPhotos ? () => filesRef.current?.click() : null}
            onRemove={onRemove}
            onRetry={onRetry}
            pages={pages}
          />
        </div>
      </form>
    </PageLayout>
  );
};
