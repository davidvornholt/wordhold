import type { SpellingPitfall } from '@wordhold/ai/pitfalls/schema';
import type { LanguageCode } from '@wordhold/db/schema/courses';
import { CoveredWhileWriting } from './covered-while-writing';

const PitfallEntry = ({
  pitfall,
  language,
}: {
  readonly pitfall: SpellingPitfall;
  readonly language: LanguageCode;
}) => {
  const entry = pitfall.segments.map((segment) => segment.text).join('');
  const tricky = pitfall.segments
    .filter((segment) => segment.tricky)
    .map((segment) => segment.text);
  return (
    <div className="grid gap-1">
      <p className="font-word text-[1.625rem] leading-tight sm:text-[2rem]">
        <span aria-hidden="true" lang={language}>
          {pitfall.segments.map((segment, index) =>
            segment.tricky ? (
              <mark
                className="text-foreground bg-transparent font-extrabold underline decoration-(length:--rule-thin) underline-offset-[0.24em]"
                // eslint-disable-next-line react/no-array-index-key -- The segments of a stored pitfall never change or reorder.
                key={index}
              >
                {segment.text}
              </mark>
            ) : (
              segment.text
            ),
          )}
        </span>
        <span className="sr-only">
          <span lang={language}>{entry}</span>, achte auf{' '}
          <span lang={language}>{tricky.join(' und ')}</span>
        </span>
      </p>
      <p className="text-muted-foreground max-w-[44em]">{pitfall.note}</p>
    </div>
  );
};

// Where a word is most often misspelled: the whole entry with its tricky
// letters marked, and a note on why they are written that way. A mark cannot
// be heard, so screen readers get the entry whole and the letters named.
//
// While the learner writes the word from memory, the note is covered in
// place. A note prepared after the card opened fades in rather than
// appearing at once.
export const SpellingPitfallNote = ({
  pitfalls,
  language,
  covered = false,
}: {
  readonly pitfalls: ReadonlyArray<SpellingPitfall> | null;
  readonly language: LanguageCode;
  readonly covered?: boolean;
}) =>
  pitfalls === null || pitfalls.length === 0 ? null : (
    <div className="grid gap-2 transition-opacity starting:opacity-0">
      <p className="eyebrow">
        {pitfalls.length === 1 ? 'Stolperstelle' : 'Stolperstellen'}
      </p>
      <CoveredWhileWriting
        className="gap-3"
        covered={covered}
        note="Ausgeblendet, solange du schreibst."
      >
        {pitfalls.map((pitfall) => (
          <PitfallEntry
            key={`${pitfall.segments.map((segment) => segment.text).join('')} ${pitfall.note}`}
            language={language}
            pitfall={pitfall}
          />
        ))}
      </CoveredWhileWriting>
    </div>
  );
