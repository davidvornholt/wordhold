import type { LanguageCode } from '@wordhold/db/schema/courses';
import type { ReactNode } from 'react';
import type { SoundControl } from '../audio/use-pronunciation-audio';
import type { PreparedExampleSentence } from '../examples/example-model';
import { CoveredWhileWriting } from './covered-while-writing';
import { SoundButton } from './sound-button';

type ExampleFrameProps = {
  readonly children: ReactNode;
  readonly sentence: SoundControl | null;
};

// Where a word's example sentence sits on a card, with the button to hear it
// at the end of the line. A card can hold the place while the sentence is
// still being prepared.
export const ExampleFrame = ({ children, sentence }: ExampleFrameProps) => (
  <div className="flex items-start gap-3">
    <div className="min-w-0 flex-1">{children}</div>
    {sentence === null ? null : (
      <SoundButton label="Satz anhören" sound={sentence} />
    )}
  </div>
);

type ExampleSentenceProps = {
  readonly example: PreparedExampleSentence;
  readonly targetLanguage: LanguageCode;
  readonly sentence: SoundControl | null;
  // The learner is writing the word from memory, and the sentence and its
  // translation show it between them. They can still be heard.
  readonly covered?: boolean;
};

// The sentence with its translation beneath.
export const ExampleSentence = ({
  example,
  targetLanguage,
  sentence,
  covered = false,
}: ExampleSentenceProps) => (
  <ExampleFrame sentence={sentence}>
    <CoveredWhileWriting
      className="gap-1"
      covered={covered}
      note="Beispielsatz ausgeblendet, solange du schreibst."
    >
      <p
        className="wrap-break-word font-[550] text-lg leading-snug"
        lang={targetLanguage}
      >
        {example.targetText}
      </p>
      {example.nativeText === null ? null : (
        <p className="wrap-break-word text-muted-foreground text-sm">
          {example.nativeText}
        </p>
      )}
    </CoveredWhileWriting>
  </ExampleFrame>
);
