import type { ChangeEventHandler, ReactNode, RefObject } from 'react';
import { countNoun } from '../../../shared/format/count';
import { actionClass } from '../../../shared/ui/action-styles';
import { Button } from '../../../shared/ui/button';
import { EnterGlyph } from '../../../shared/ui/enter-glyph';
import { useCoarsePointer } from './use-coarse-pointer';

type FilesSelected = (files: ReadonlyArray<File>) => void;

const fileSelectionHandler =
  (onFilesSelected: FilesSelected): ChangeEventHandler<HTMLInputElement> =>
  (event) => {
    onFilesSelected(Array.from(event.currentTarget.files ?? []));
    event.currentTarget.value = '';
  };

// The file field itself is not drawn, so its label shows where the keyboard
// is.
const pickerClass =
  'relative has-focus-visible:outline-3 has-focus-visible:outline-ring has-focus-visible:outline-offset-3';

type PhotoPickerProps = {
  readonly label: string;
  // Opens the camera on the back of a phone, for one page.
  readonly camera: boolean;
  // The screen's key, which Enter presses.
  readonly primary: boolean;
  readonly fieldRef?: RefObject<HTMLInputElement | null>;
  readonly onFilesSelected: FilesSelected;
};

// A file field drawn as an action: its label is the key or a link.
const PhotoPicker = ({
  label,
  camera,
  primary,
  fieldRef,
  onFilesSelected,
}: PhotoPickerProps) => (
  <label
    className={actionClass(primary ? 'primary' : 'quiet', pickerClass)}
    data-enter-key={primary ? '' : undefined}
  >
    {label}
    <input
      accept="image/jpeg, image/png, image/webp"
      capture={camera ? 'environment' : undefined}
      className="sr-only"
      multiple={!camera}
      onChange={fileSelectionHandler(onFilesSelected)}
      ref={fieldRef}
      type="file"
    />
    {primary ? <EnterGlyph /> : null}
  </label>
);

type CaptureActionsProps = {
  readonly acceptsPhotos: boolean;
  readonly busy: boolean;
  // How many photos wait to be read.
  readonly waiting: number;
  // The way on to the review once every page is read, or null.
  readonly reviewAction: ReactNode;
  // The field that takes several files, which the blank sheet opens too.
  readonly filesRef: RefObject<HTMLInputElement | null>;
  readonly onFilesSelected: FilesSelected;
};

// What the screen offers next, with one key: choosing photos while there
// are none, reading them once there are, and the review once they are read.
// Whatever is not the key stands beside it as a link.
export const CaptureActions = ({
  acceptsPhotos,
  busy,
  waiting,
  reviewAction,
  filesRef,
  onFilesSelected,
}: CaptureActionsProps) => {
  const coarse = useCoarsePointer();
  const readKey =
    busy || waiting > 0 ? (
      <Button disabled={busy} enter={true} type="submit">
        {busy
          ? 'Wird verarbeitet …'
          : `${countNoun(waiting, 'Seite', 'Seiten')} auslesen`}
      </Button>
    ) : null;
  const key = reviewAction ?? readKey;
  const pickerIsKey = key === null;
  const files = (
    <PhotoPicker
      camera={false}
      fieldRef={filesRef}
      key="files"
      label="Fotos auswählen"
      onFilesSelected={onFilesSelected}
      primary={pickerIsKey && !coarse}
    />
  );
  const camera = (
    <PhotoPicker
      camera={true}
      key="camera"
      label="Foto aufnehmen"
      onFilesSelected={onFilesSelected}
      primary={pickerIsKey && coarse}
    />
  );
  if (key === null && !acceptsPhotos) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-1">
      {key}
      {acceptsPhotos ? (
        <fieldset className="flex min-w-0 flex-wrap items-center gap-x-8 gap-y-1">
          <legend className="sr-only">Fotos hinzufügen</legend>
          {coarse ? [camera, files] : [files, camera]}
        </fieldset>
      ) : null}
    </div>
  );
};
