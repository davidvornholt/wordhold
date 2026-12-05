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

// On a line of standing letters the toggle stands on the rule at the line's
// end, above the field, which would otherwise cover it. In a field that
// wraps it keeps to the corner.
const togglePlace = {
  line: 'relative col-start-1 row-start-1 mb-[0.2em] flex self-end justify-self-end',
  page: 'col-start-1 row-start-1 m-px flex self-start justify-self-end',
} as const;

// On the line the sample is a letter like the ones typed there, standing on
// the rule; in a field that wraps it is set like the text.
const toggleType = {
  line: 'items-end pb-0.5 font-word text-[1.625rem] leading-[0.9] sm:text-[2.25rem]',
  page: 'font-[650] text-lg',
} as const;

// Characters to add to an answer field. The toggle sits inside the field,
// so a closed palette takes no room. It stays open or closed across cards
// once chosen, since a subject that needs it needs it on every card.
// Rendered in the field's grid, after the field: the toggle shares the
// field's cell and the characters take the row beneath.
export const CharacterPalette = ({
  characters,
  disabled,
  fieldRef,
  placement,
}: {
  readonly characters: CharacterSet;
  readonly disabled: boolean;
  readonly fieldRef: RefObject<PaletteField | null>;
  readonly placement: keyof typeof togglePlace;
}) => {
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
    <>
      <span className={togglePlace[placement]}>
        <Button
          aria-controls={paletteId}
          aria-expanded={open}
          aria-label={`${characters.sample} Sonderzeichen`}
          className={`${toggleType[placement]} aria-expanded:bg-foreground aria-expanded:text-background`}
          onClick={toggle}
          onMouseDown={keepFieldFocus}
          title="Sonderzeichen"
          variant="icon"
        >
          <span aria-hidden="true">{characters.sample}</span>
        </Button>
      </span>
      <div
        className={`col-start-1 row-start-2 flex flex-col gap-2 text-base ${placement === 'line' ? 'mt-3' : ''}`}
        hidden={!open}
        id={paletteId}
      >
        {characters.groups.map((group) => (
          <fieldset className="flex flex-wrap gap-1" key={group.label}>
            <legend className="sr-only">{group.label}</legend>
            {group.characters.map(({ character, name }) => (
              <button
                aria-label={name}
                className="border-(length:--rule-thin) min-h-11 min-w-11 border-input font-[650] text-lg hover:bg-foreground hover:text-background focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-3 disabled:opacity-50"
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
    </>
  );
};
