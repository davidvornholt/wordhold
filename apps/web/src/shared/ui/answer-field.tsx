import type { ReactNode, RefObject } from 'react';
import { useCallback, useRef } from 'react';
import { TypedLine } from '../letters/typed-line';
import {
  answerFieldStates,
  answerLineType,
  answerPageType,
  pageMeasure,
} from './field-styles';
import { submitOnEnter, submitOnEveryEnter } from './submit-on-enter';
import { type Cursor, useCursorHandover } from './use-cursor-handover';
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

// The cursor on its way from one shape of the field to the other.
type HandoverProps = { readonly cursorRef: RefObject<Cursor | null> };

type PageFieldProps = Omit<AnswerFieldProps, 'wraps' | 'stands' | 'fits'> &
  HandoverProps;

// A field that wraps and grows with its text, on a thin rule.
const PageField = ({
  multiline,
  fieldRef,
  cursorRef,
  missed = false,
  pending = false,
  judged = false,
  onChange,
  ...field
}: PageFieldProps) => {
  useCursorHandover(fieldRef, cursorRef);
  const type = `${multiline ? answerPageType : answerLineType} col-start-1 row-start-1`;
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
    // The rule a definition is written on is as long as its lines, and so
    // is what runs along it while the answer is checked.
    <div className={`grid gap-3 ${multiline ? pageMeasure : ''}`}>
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
    </div>
  );
};

type LineFieldProps = Omit<AnswerFieldProps, 'multiline' | 'wraps'> &
  HandoverProps;

// A word or phrase is typed in the letters it will stand in, on the rule it
// will stand on. Nothing on the line moves while it is typed. An empty line
// says nothing: the cursor that stands on it says where to write. The
// field's own placeholder stays for assistive technology and is not drawn.
const LineField = ({
  fieldRef,
  cursorRef,
  pending = false,
  stands,
  fits,
  onChange,
  missed: _missed,
  judged: _judged,
  ...field
}: LineFieldProps) => {
  useCursorHandover(fieldRef, cursorRef);
  // The same function on every render. Given a new one, React takes the
  // field out of the reference before it draws the typed letter and puts it
  // back afterwards, and the line would place its cursor in between, without
  // a field to ask (use-typed-caret.ts).
  const attach = useCallback(
    (node: HTMLInputElement | null) => {
      fieldRef.current = node;
    },
    [fieldRef],
  );
  return (
    <WordLine fits={[field.value, fits ?? '']} pending={pending}>
      {stands === undefined ? null : (
        <span
          aria-hidden="true"
          className={`word-line-stand ${field.value === '' ? '' : 'invisible'}`}
          // While it is seen, it is the word that sinks when the card moves
          // on. Once something is typed, that is the typed text.
          data-answer-word={field.value === '' ? '' : undefined}
        >
          {stands}
        </span>
      )}
      <TypedLine
        disabled={field.disabled}
        fieldRef={fieldRef}
        text={field.value}
      />
      <input
        {...field}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        className="word-input bg-transparent placeholder:text-transparent focus-visible:outline-none disabled:opacity-100"
        onChange={(event) => onChange(event.target.value)}
        ref={attach}
        spellCheck={false}
      />
    </WordLine>
  );
};

// The one field a practice or learning card answers in. A word is typed on
// a line of standing letters; a definition, a text or a sentence wraps, so
// it is written in the body face.
export const AnswerField = ({
  multiline,
  wraps = false,
  ...rest
}: AnswerFieldProps) => {
  const cursorRef = useRef<Cursor | null>(null);
  return multiline || wraps ? (
    <PageField cursorRef={cursorRef} multiline={multiline} {...rest} />
  ) : (
    <LineField cursorRef={cursorRef} {...rest} />
  );
};
