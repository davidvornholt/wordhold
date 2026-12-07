import type { ReactNode } from 'react';

type WordCardProps = {
  // What to do with the word: "Übersetze auf Englisch".
  readonly instruction: ReactNode;
  readonly word: string;
  readonly wordId: string;
  readonly wordLang: string | undefined;
  // A short note on how to answer, close under the word.
  readonly hint?: ReactNode;
  // What the answer is written on: a line of standing letters, which
  // brings its own height, or a page of text, which needs room under the
  // word.
  readonly body?: 'line' | 'page';
  // The line the answer is written on, and once answered, what became of
  // it.
  readonly children?: ReactNode;
  // The key that checks or continues the card and what stands beside it.
  readonly actions: ReactNode;
  // What comes with the answer without being part of the verdict, such as
  // the word in a sentence. It stands under the key, from the page's left
  // edge like everything else on the card.
  readonly aside?: ReactNode;
  // What helps to write the answer, such as characters the keyboard lacks.
  // It stands under the key, so that nothing above it moves when it comes,
  // opens or goes.
  readonly tools?: ReactNode;
};

// One card of a round: the word asked for, the line the answer is written
// on, and the key. The word asked for is a heading in plain type, so the
// only rule on the card is the one the answer stands on. Everything is set
// from the page's left edge and from the top, so the word does not move
// when the verdict arrives.
export const WordCard = ({
  instruction,
  word,
  wordId,
  wordLang,
  hint,
  body = 'line',
  children,
  actions,
  aside,
  tools,
}: WordCardProps) => (
  <div className="flex flex-col">
    <p className="eyebrow">{instruction}</p>
    <h2
      className="wrap-break-word mt-2 max-w-[26em] hyphens-auto text-balance font-display text-[1.625rem] sm:text-[2.25rem]"
      id={wordId}
      lang={wordLang}
    >
      {word}
    </h2>
    {hint === undefined ? null : (
      <div className="mt-2 max-w-[44em] text-muted-foreground">{hint}</div>
    )}
    <div
      className={`flex flex-col ${body === 'page' ? 'mt-5 sm:mt-8' : 'mt-2 sm:mt-4'}`}
    >
      {children}
    </div>
    {/* Each part is as wide as what it holds, so a button that belongs to a
        sentence stands at the sentence's end and not at the page's edge. */}
    <div className="mt-3 flex flex-col items-start gap-y-5 sm:mt-6">
      {actions}
      {aside}
    </div>
    <div className="mt-4 empty:hidden sm:mt-6">{tools}</div>
  </div>
);
