/*
 * Form field styling. text-base (16px) is deliberate: smaller input fonts
 * make mobile Safari zoom into the field on focus.
 */
export const focusRing =
  'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ring';

// A field is the rule it is written on. While it is written on, the rule
// is twice as thick.
const ruleFocus =
  'focus-visible:shadow-[0_var(--rule-thin)_0_0_var(--ring)] focus-visible:outline-none';

const ruled = `border-input border-b-(length:--rule-thin) bg-transparent placeholder:text-muted-foreground ${ruleFocus}`;

// For fields sitting on the page background.
export const fieldClass = `min-h-11 py-2 text-base ${ruled}`;

// A short code that is read off another screen and typed here, such as the
// one a terminal shows: large, in the letters words are set in, with figures
// of one width.
export const codeFieldClass = `min-h-14 py-1 font-word text-[2rem] uppercase tabular-nums tracking-[0.06em] sm:text-[2.5rem] ${ruled}`;

// A long code that is pasted or comes with a link, such as an invitation:
// in the same letters, a size that keeps most of it in view.
export const longCodeFieldClass = `min-h-12 py-1.5 font-word text-[1.375rem] tabular-nums ${ruled}`;

// The line on a practice or learning card that the answer is written on, the
// way a word is written on an index card: in the card's display face, on a
// rule that takes the focus color while it is written on. Writing the word is
// the whole act, so it is large. The type and spacing are kept apart from
// the field's own states, so a copy laid under the field can match it to the
// pixel.
export const answerLineType =
  'min-h-12 w-full border-b-(length:--rule-shelf) pt-1 pb-1.5 font-word text-3xl leading-snug';

// How wide text that runs on is set on a card: about ninety letters to a
// line, as the card's hints and explanations are. The card's column is far
// wider on a large screen, where a line that long is hard to follow back.
export const pageMeasure = 'max-w-[44rem]';

// A definition, a text or a sentence wraps, so it is written in the body
// face, which reads better at length, above a single rule that moves down
// as the answer grows.
export const answerPageType = `min-h-12 w-full ${pageMeasure} border-b-(length:--rule-thin) pt-2 pb-2 text-lg leading-8`;

export const answerFieldStates =
  'bg-transparent placeholder:text-muted-foreground focus-visible:outline-none disabled:text-foreground';

// A field in a list of many rows, such as the related words of every
// vocabulary: the line it is written on, a little lower than a field that
// stands alone.
export const ledgerFieldClass = `min-h-10 w-full py-2 text-base disabled:text-muted-foreground ${ruled}`;

// The lines of an entry card, where a word, term or text is written down or
// corrected the way an answer is written on a practice card.
const entryLineStates = `${answerFieldStates} border-input ${ruleFocus}`;

// A word, term or title, in the letters standing words are set in.
export const entryWordLineClass = `min-h-12 w-full border-b-(length:--rule-thin) pt-1 pb-1.5 font-word text-3xl leading-snug ${entryLineStates}`;

const entryTextLine = `min-h-12 w-full border-b-(length:--rule-thin) pt-2 pb-1.5 ${entryLineStates}`;

// What runs on, such as a sentence, a definition or a text, in the body
// face, which reads better at length.
export const entryTextLineClass = `${entryTextLine} text-lg leading-7`;

// The translation under a sentence, a size smaller, as it follows from it.
export const entryTranslationLineClass = `${entryTextLine} text-base leading-6`;

// A choice on an entry card, such as where its entries go, on a rule like
// the lines written on, so the card holds no boxes.
export const entryChoiceLineClass = `min-h-11 border-b-(length:--rule-thin) py-2 text-base ${entryLineStates}`;
