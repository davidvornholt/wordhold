import { Button } from '../../../shared/ui/button';
import type { QueuedPage } from '../services/upload-queue';
import { Shelf, StandingSheet } from './sheet-shelf';
import {
  sheetCaptionClass,
  sheetSizeClass,
  sheetStandClass,
} from './sheet-shelf-styles';

const failureLabel = (
  page: Extract<QueuedPage, { readonly stage: 'failed' }>,
): string =>
  page.pageId === null ? 'Hochladen fehlgeschlagen' : 'Auslesen fehlgeschlagen';

// Where the page stands, in words.
const SheetStatus = ({ page }: { readonly page: QueuedPage }) => {
  switch (page.stage) {
    case 'waiting':
      return <p className="text-muted-foreground">Wartet</p>;
    case 'uploading':
      return <p>Foto wird gespeichert</p>;
    case 'extracting':
      return <p>Einträge werden gelesen</p>;
    case 'ready':
      return <p className="font-[650]">Bereit zum Prüfen</p>;
    case 'failed':
      return (
        <>
          <p className="font-[650]">{failureLabel(page)}</p>
          <p role="alert">{page.error}</p>
        </>
      );
    default:
      return page satisfies never;
  }
};

type CaptureSheetProps = {
  readonly page: QueuedPage;
  readonly index: number;
  readonly busy: boolean;
  readonly onRemove: (pageId: string) => void;
  readonly onRetry: (
    page: Extract<QueuedPage, { readonly stage: 'failed' }>,
  ) => Promise<void> | void;
};

// One photographed page on the shelf, with what became of it under the
// shelf. It is tipped until it is read.
export const CaptureSheet = ({
  page,
  index,
  busy,
  onRemove,
  onRetry,
}: CaptureSheetProps) => {
  const reading = page.stage === 'uploading' || page.stage === 'extracting';
  return (
    <li className="flex min-w-0 flex-col">
      <StandingSheet
        index={index}
        marked={page.stage === 'failed'}
        src={page.previewUrl}
        upright={page.stage === 'ready'}
      />
      <Shelf reading={reading} />
      <div className={sheetCaptionClass}>
        <p className="font-[650] text-lg">Seite {index + 1}</p>
        <p className="truncate text-muted-foreground text-sm">
          {page.file.name}
        </p>
        <div className="mt-1.5 flex flex-col gap-1">
          <SheetStatus page={page} />
        </div>
        <div className="flex flex-wrap gap-x-5">
          {page.stage === 'failed' ? (
            <Button
              disabled={busy}
              onClick={() => onRetry(page)}
              variant="quiet"
            >
              Erneut versuchen
            </Button>
          ) : null}
          {reading ? null : (
            <Button
              aria-label={`Seite ${index + 1} entfernen`}
              disabled={busy}
              onClick={() => onRemove(page.id)}
              variant="quiet-muted"
            >
              Entfernen
            </Button>
          )}
        </div>
      </div>
    </li>
  );
};

type BlankSheetProps = {
  // Photos are being dragged over the screen.
  readonly dragging: boolean;
  // Opens the file field. The sheet is a second way to it for the pointer;
  // the keyboard and assistive technology have the field itself.
  readonly onPick: () => void;
  // No photo stands on the shelf yet, so what the sheet says has the row.
  readonly alone: boolean;
};

// Where the next photo will stand: a sheet that is not there yet, so only
// its outline. It fills and stands up while photos are held over the screen.
export const BlankSheet = ({ dragging, onPick, alone }: BlankSheetProps) => (
  <div className="flex min-w-0 flex-col">
    <div className={sheetStandClass}>
      <button
        aria-hidden="true"
        className={`border-(length:--rule-thin) aspect-3/4 origin-bottom-left border-input ${sheetSizeClass} transition-[rotate,background-color] ease-settle hover:rotate-0 hover:bg-paper ${
          dragging ? 'rotate-0 bg-paper' : '-rotate-3'
        }`}
        onClick={onPick}
        tabIndex={-1}
        type="button"
      />
    </div>
    <Shelf />
    <p
      className={`pe-4 pt-3 font-[650] text-lg empty:hidden ${
        alone ? 'sm:whitespace-nowrap' : ''
      }`}
    >
      {dragging ? 'Loslassen, um die Fotos hinzuzufügen' : null}
    </p>
  </div>
);
