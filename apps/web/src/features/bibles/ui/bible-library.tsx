import { type SubmitEvent, useId, useRef, useState } from 'react';
import { Button } from '../../../shared/ui/button';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog';
import { faultClass } from '../../../shared/ui/fault-styles';
import { focusRing } from '../../../shared/ui/field-styles';
import { ruledListClass } from '../../../shared/ui/surface-styles';
import type { BibleSummary } from '../schemas/bible-models';

type BibleLibraryProps = {
  readonly bibles: ReadonlyArray<BibleSummary>;
  readonly upload: (file: File) => Promise<BibleSummary>;
  readonly remove: (bibleId: string) => Promise<void>;
};

const verseCount = (count: number) =>
  `${count.toLocaleString('de-DE')} ${count === 1 ? 'Vers' : 'Verse'}`;

const failure = (cause: unknown, fallback: string) =>
  cause instanceof Error && cause.message !== '' ? cause.message : fallback;

type Status = {
  readonly text: string;
  readonly failed: boolean;
};

const noStatus: Status = { text: '', failed: false };

// The Bibles a person uploaded, to look up texts in any of their
// collections. Each is private to them; nobody else can read it.
export const BibleLibrary = ({ bibles, upload, remove }: BibleLibraryProps) => {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(noStatus);
  const [removing, setRemoving] = useState<BibleSummary | null>(null);
  // A removed Bible takes its row and remove button with it, so focus then
  // goes to the heading instead of the page body.
  const [removed, setRemoved] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingId = useId();

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (file === null) {
      return;
    }
    const form = event.currentTarget;
    setBusy(true);
    setStatus({ text: `${file.name} wird hochgeladen …`, failed: false });
    try {
      const bible = await upload(file);
      form.reset();
      setFile(null);
      setStatus({
        text: `${bible.abbreviation} hochgeladen: ${verseCount(bible.verseCount)}.`,
        failed: false,
      });
    } catch (cause) {
      setStatus({
        text: failure(
          cause,
          'Die Bibel wurde nicht hochgeladen. Versuche es noch einmal.',
        ),
        failed: true,
      });
    } finally {
      setBusy(false);
    }
  };

  const confirmRemoval = async () => {
    if (removing === null) {
      return;
    }
    setBusy(true);
    try {
      await remove(removing.id);
      setRemoved(true);
      setStatus({ text: `${removing.abbreviation} entfernt.`, failed: false });
    } catch (cause) {
      setStatus({
        text: failure(
          cause,
          `${removing.abbreviation} wurde nicht entfernt. Versuche es noch einmal.`,
        ),
        failed: true,
      });
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  };

  return (
    <section aria-labelledby={headingId} className="flex flex-col">
      {/* The heading is focused once a Bible is removed, as the place that
          row stood in, not as a control, so it shows no focus ring. */}
      <h2
        className="font-display text-[1.375rem] outline-none sm:text-2xl"
        id={headingId}
        ref={headingRef}
        tabIndex={-1}
      >
        Bibeln
      </h2>
      <p className="mt-2 max-w-[44em] text-muted-foreground">
        Mit einer Bibel schlägst du Bibelstellen nach, statt sie abzuschreiben:
        Schreib beim Eintragen die Stelle als Titel, zum Beispiel „Joh 3,16“,
        und Wordhold setzt den Text ein. Lade dafür eine Bibel im MySword-Format
        hoch, deren Dateiname auf „.bbl.mybible“ endet. Deine Bibeln gelten für
        alle deine Sammlungen und nur du kannst sie lesen.
      </p>
      {bibles.length === 0 ? null : (
        <ul className={`mt-6 ${ruledListClass}`}>
          {bibles.map((bible) => (
            <li
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3"
              key={bible.id}
            >
              <span className="flex flex-col">
                <span className="font-[650] text-lg">{bible.abbreviation}</span>
                <span className="text-muted-foreground">
                  {bible.name === bible.abbreviation
                    ? verseCount(bible.verseCount)
                    : `${bible.name} · ${verseCount(bible.verseCount)}`}
                </span>
              </span>
              <Button
                aria-label={`${bible.abbreviation} entfernen`}
                disabled={busy}
                onClick={() => {
                  setRemoved(false);
                  setRemoving(bible);
                }}
                variant="quiet"
              >
                Entfernen
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        aria-busy={busy}
        className="mt-7 flex flex-col items-start gap-4"
        onSubmit={submit}
      >
        <label className="flex flex-col gap-1">
          <span className="eyebrow">Bibel im MySword-Format</span>
          {/* The browser's own button for choosing a file is set as a link,
              like every action that is not the screen's key. */}
          <input
            className={`max-w-full text-base file:me-4 file:min-h-11 file:cursor-pointer file:border-0 file:bg-transparent file:p-0 file:font-[650] file:text-foreground file:underline file:decoration-2 file:underline-offset-2 disabled:file:cursor-default ${focusRing}`}
            disabled={busy}
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            type="file"
          />
        </label>
        <Button disabled={busy || file === null} type="submit">
          Hochladen
        </Button>
        <output
          aria-label="Status beim Hochladen und Entfernen von Bibeln"
          className={status.failed ? faultClass : 'empty:hidden'}
        >
          {status.text}
        </output>
      </form>
      <ConfirmDialog
        busy={busy}
        cancelLabel="Abbrechen"
        confirmLabel="Entfernen"
        description="Die Bibel wird gelöscht. Texte, die du aus ihr eingetragen hast, bleiben in deinen Sammlungen."
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          confirmRemoval().catch(() => undefined);
        }}
        open={removing !== null}
        returnFocusRef={removed ? headingRef : undefined}
        title={`${removing?.abbreviation ?? 'Bibel'} entfernen?`}
      />
    </section>
  );
};
