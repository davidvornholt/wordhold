import type { ReactNode, RefObject } from 'react';
import { TypedTails } from '../letters/typed-tails';
import type { CharacterSet } from '../practice/answer-characters';
import { CharacterPalette } from './character-palette';
import {
  answerFieldStates,
  answerLineType,
  answerPageType,
} from './field-styles';
import { submitOnEnter, submitOnEveryEnter } from './submit-on-enter';
import { WordLine } from './word-line';

export type AnswerFieldElement = HTMLInputElement | HTMLTextAreaElement;

type AnswerFieldProps = {
  // A definition is a sentence or two, so it gets room to wrap. Enter still
  // submits, as in the one-line field; Shift+Enter starts a new line.
  readonly multiline: boolean;
  // A one-line field that wraps in the word's type, for a phrase to copy
  // that is too long to stand on one line.
  readonly wraps?: boolean;
  // What stands on a one-line field's line while nothing is typed, in place
  // of the placeholder: the word to copy. It gives way as typing starts.
  readonly stands?: ReactNode;
  // A text the line has to fit besides what is typed, so that its letters
  // keep their size while that text is written.
  readonly fits?: string;
  readonly fieldRef: RefObject<AnswerFieldElement | null>;
  // Characters the keyboard lacks, offered from the field's end; null where
  // the keyboard has them all or the field takes no more input.
  readonly characters: CharacterSet | null;
  readonly id?: string;
  readonly 'aria-describedby'?: string;
  readonly 'aria-label'?: string;
  readonly disabled: boolean;
  readonly lang?: string;
  // The last copy did not match, so the line takes the warning color.
  readonly missed?: boolean;
  // The answer is being checked: a mark runs along the line meanwhile.
  readonly pending?: boolean;
  // The answer has been judged and stays on the card as it was written, so
  // its line goes.
  readonly judged?: boolean;
  readonly placeholder?: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
};

const lineColor = (missed: boolean, judged: boolean): string => {
  if (judged) {
    return 'border-transparent';
  }
  // A missed copy keeps the warning color, so its focus thickens the line.
  return missed
    ? 'border-warning-foreground focus-visible:shadow-[0_2px_0_var(--color-warning-foreground)]'
    : 'border-input focus-visible:border-ring';
};

// A copy of the field's text laid under it in the same type and width. It
// sets the height of a field that wraps, which grows with its text in every
// browser. A line break at the very end still takes a line in the field, so
// the copy ends in a space that takes that line too.
const FieldShadow = ({
  className,
  placeholder,
  value,
}: {
  readonly className: string;
  readonly placeholder: string | undefined;
  readonly value: string;
}) => (
  <div
    aria-hidden="true"
    className={`${className} wrap-break-word pointer-events-none invisible select-none whitespace-pre-wrap border-transparent`}
  >
    {`${value === '' ? (placeholder ?? '') : value} `}
  </div>
);

type PageFieldProps = Omit<AnswerFieldProps, 'wraps' | 'stands' | 'fits'>;

// A field that wraps and grows with its text, on a thin rule.
const PageField = ({
  multiline,
  fieldRef,
  characters,
  missed = false,
  pending = false,
  judged = false,
  onChange,
  ...field
}: PageFieldProps) => {
  // Room for the palette's toggle, so text never runs beneath it.
  const toggleRoom = characters === null ? '' : 'pr-13';
  const type = `${multiline ? answerPageType : answerLineType} ${toggleRoom} col-start-1 row-start-1`;
  // The answer has to come from memory: neither the browser nor the keyboard
  // may correct it, suggest words, or mark a misspelling before it is sent.
  const shared = {
    ...field,
    autoCapitalize: 'off',
    autoComplete: 'off',
    autoCorrect: 'off',
    spellCheck: false,
    className: `${type} ${answerFieldStates} ${lineColor(missed, judged)}`,
  };
  const attach = (node: AnswerFieldElement | null) => {
    fieldRef.current = node;
  };
  return (
    <div className="grid gap-3">
      <FieldShadow
        className={type}
        placeholder={field.placeholder}
        value={field.value}
      />
      <textarea
        {...shared}
        className={`${shared.className} resize-none overflow-hidden`}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={multiline ? submitOnEnter : submitOnEveryEnter}
        ref={attach}
        rows={1}
      />
      {pending ? (
        <span
          aria-hidden="true"
          className="pointer-events-none col-start-1 row-start-1 h-0.5 self-end overflow-hidden motion-reduce:hidden"
        >
          <span className="block h-full w-1/3 animate-scan bg-primary" />
        </span>
      ) : null}
      {characters === null ? null : (
        <CharacterPalette
          characters={characters}
          disabled={field.disabled}
          fieldRef={fieldRef}
          placement="page"
        />
      )}
    </div>
  );
};

// The words "Deine Antwort" on an empty line, small beside the tall cursor,
// so the line itself stays what the eye lands on. They come a moment after
// the line, when the answer of the card before has sunk behind its rule.
const linePlaceholder =
  'inline-block animate-appear whitespace-nowrap font-word text-[max(0.3em,1.25rem)] text-muted-foreground leading-[0.66] [animation-delay:var(--motion-fast)]';

type LineFieldProps = Omit<AnswerFieldProps, 'multiline' | 'wraps'>;

// A word or phrase is typed in the letters it will stand in, on the rule it
// will stand on. Nothing on the line moves while it is typed. The field's
// own placeholder stays for assistive technology and is not drawn.
const LineField = ({
  fieldRef,
  characters,
  pending = false,
  stands,
  fits,
  onChange,
  missed: _missed,
  judged: _judged,
  ...field
}: LineFieldProps) => (
  <WordLine
    below={
      characters === null ? null : (
        <CharacterPalette
          characters={characters}
          disabled={field.disabled}
          fieldRef={fieldRef}
          placement="line"
        />
      )
    }
    fits={[field.value, fits ?? '']}
    padded={characters !== null}
    pending={pending}
  >
    <TypedTails fieldRef={fieldRef} text={field.value} />
    <span
      aria-hidden="true"
      className={`word-line-stand ${field.value === '' ? '' : 'invisible'}`}
    >
      {stands ?? <span className={linePlaceholder}>{field.placeholder}</span>}
    </span>
    <input
      {...field}
      autoCapitalize="off"
      autoComplete="off"
      autoCorrect="off"
      className={`word-input bg-transparent caret-foreground placeholder:text-transparent focus-visible:outline-none disabled:text-foreground disabled:opacity-100 ${characters === null ? '' : 'pe-13'}`}
      onChange={(event) => onChange(event.target.value)}
      ref={(node) => {
        fieldRef.current = node;
      }}
      spellCheck={false}
    />
  </WordLine>
);

// The one field a practice or learning card answers in. A word is typed on
// a line of standing letters; a definition, a text or a sentence wraps, so
// it is written in the body face. The wrapper stays when the palette goes,
// so the field keeps its focus.
export const AnswerField = ({
  multiline,
  wraps = false,
  ...rest
}: AnswerFieldProps) =>
  multiline || wraps ? (
    <PageField multiline={multiline} {...rest} />
  ) : (
    <LineField {...rest} />
  );
