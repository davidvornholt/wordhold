import { useId } from 'react';
import { countNoun } from '../../../shared/format/count';
import {
  processedUploadCount,
  type QueuedPage,
} from '../services/upload-queue';
import { BlankSheet, CaptureSheet } from './capture-sheet';
import { shelfRowClass } from './sheet-shelf-styles';

type CaptureUploadQueueProps = {
  readonly busy: boolean;
  readonly pages: ReadonlyArray<QueuedPage>;
  // Photos are being dragged over the screen.
  readonly dragging: boolean;
  // Opens the file field, or null once no more photos are taken.
  readonly onPick: (() => void) | null;
  readonly onRemove: (pageId: string) => void;
  readonly onRetry: (
    page: Extract<QueuedPage, { readonly stage: 'failed' }>,
  ) => Promise<void> | void;
};

// The photographed pages as sheets on a shelf, in the order they will be
// read, and how far the reading has come, in words. While more photos are
// taken, a blank sheet stands where the next one goes.
export const CaptureUploadQueue = ({
  busy,
  pages,
  dragging,
  onPick,
  onRemove,
  onRetry,
}: CaptureUploadQueueProps) => {
  const headingId = useId();
  const blank =
    onPick === null ? null : (
      <BlankSheet
        alone={pages.length === 0}
        dragging={dragging}
        onPick={onPick}
      />
    );
  if (pages.length === 0) {
    return blank === null ? null : <div className={shelfRowClass}>{blank}</div>;
  }

  const processed = processedUploadCount(pages);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 className="sr-only" id={headingId}>
        Ausgewählte Seiten
      </h2>
      <output
        aria-live="polite"
        className="font-display text-[1.375rem] sm:text-2xl"
      >
        {processed === 0
          ? `${countNoun(pages.length, 'Foto', 'Fotos')} ausgewählt`
          : `${processed} von ${countNoun(pages.length, 'Seite', 'Seiten')} verarbeitet`}
      </output>
      <div className={shelfRowClass}>
        <ol className="contents">
          {pages.map((page, index) => (
            <CaptureSheet
              busy={busy}
              index={index}
              key={page.id}
              onRemove={onRemove}
              onRetry={onRetry}
              page={page}
            />
          ))}
        </ol>
        {blank}
      </div>
    </section>
  );
};
