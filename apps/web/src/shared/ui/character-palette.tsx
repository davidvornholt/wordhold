import { ChevronDown } from 'lucide-react';
import { type MouseEvent, type RefObject, useId, useState } from 'react';
import type { CharacterSet } from '../practice/answer-characters';
import { Button } from './button';
import {
  rememberPreference,
  useRememberedPreference,
} from './remembered-preference';

type PaletteField = HTMLInputElement | HTMLTextAreaElement;

// Typed at the cursor, as if from the keyboard. React learns of a value set
// from code only through an input event.
const insertAtCursor = (field: PaletteField, text: string) => {
  const end = field.value.length;
  field.setRangeText(
    text,
    field.selectionStart ?? end,
    field.selectionEnd ?? end,
    'end',
  );
  field.dispatchEvent(new Event('input', { bubbles: true }));
};

// A tap would otherwise move focus off the field and close the phone's
// keyboard. Keyboard users keep focus on the palette instead.
const keepFieldFocus = (event: MouseEvent) => event.preventDefault();

type PaletteProps<Characters> = {
  readonly characters: Characters;
  // The field takes no input for the moment, such as while it is checked.
  readonly disabled: boolean;
  readonly fieldRef: RefObject<PaletteField | null>;
};

const Palette = ({
  characters,
  disabled,
  fieldRef,
}: PaletteProps<CharacterSet>) => {
  const paletteId = useId();
  const storageKey = `wordhold-character-palette-${characters.key}`;
  const remembered = useRememberedPreference(storageKey) === 'open';
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? remembered;
  const toggle = () => {
    setChosen(!open);
    rememberPreference(storageKey, open ? 'closed' : 'open');
  };
  const insert = (character: string) => {
    if (fieldRef.current !== null) {
      insertAtCursor(fieldRef.current, character);
    }
  };
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        aria-controls={paletteId}
        aria-expanded={open}
        className="group"
        onClick={toggle}
        onMouseDown={keepFieldFocus}
        variant="quiet-muted"
      >
        Sonderzeichen
        <ChevronDown
          aria-hidden="true"
          className="size-4 group-aria-expanded:rotate-180"
          strokeWidth={2.5}
        />
      </Button>
      <div className="flex flex-col gap-2" hidden={!open} id={paletteId}>
        {characters.groups.map((group) => (
          <fieldset className="flex flex-wrap gap-1" key={group.label}>
            <legend className="sr-only">{group.label}</legend>
            {group.characters.map(({ character, name }) => (
              <button
                aria-label={name}
                // A field that is only being checked is back in a moment, so
                // the characters dim only once that lasts.
                className="border-(length:--rule-thin) min-h-11 min-w-11 border-input font-[650] text-lg transition-opacity duration-(--motion-fast) hover:bg-foreground hover:text-background focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-3 disabled:opacity-50 disabled:delay-500"
                disabled={disabled}
                key={character}
                onClick={() => insert(character)}
                onMouseDown={keepFieldFocus}
                type="button"
              >
                {character}
              </button>
            ))}
          </fieldset>
        ))}
      </div>
    </div>
  );
};

// Characters to add to the card's answer field, under the card's key: the
// line the answer is written on and the key keep their places whether the
// characters are shown or not. They stay shown or hidden across cards once
// chosen, since a subject that needs them needs them on every card. An
// answer that needs no such characters gets nothing.
export const CharacterPalette = ({
  characters,
  ...palette
}: PaletteProps<CharacterSet | null>) =>
  characters === null ? null : <Palette characters={characters} {...palette} />;
