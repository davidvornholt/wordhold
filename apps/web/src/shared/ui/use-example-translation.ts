import { useEffect, useRef, useState } from 'react';
import type { ExampleDraft } from '../examples/example-draft';

type ExampleTranslationInput = {
  readonly entry: ExampleDraft;
  readonly disabled: boolean;
  readonly translate: (
    targetText: string,
  ) => Promise<{ readonly native: string }>;
  readonly onTranslated: (sentence: string, native: string) => void;
};

// Translate on mount and on blur, never on every keystroke. A later blur can
// supersede an unfinished request without losing the learner's rewrite.
export const useExampleTranslation = ({
  entry,
  disabled,
  translate,
  onTranslated,
}: ExampleTranslationInput) => {
  const [translating, setTranslating] = useState(false);
  const [translationError, setTranslationError] = useState(false);
  const activeRequestRef = useRef<{ readonly sentence: string } | null>(null);
  const sentence = entry.example.trim();
  const needsTranslation = sentence !== '' && entry.exampleNativeText === '';

  const translateSentence = async () => {
    if (
      !needsTranslation ||
      disabled ||
      activeRequestRef.current?.sentence === sentence
    ) {
      return;
    }
    const request = { sentence };
    activeRequestRef.current = request;
    setTranslating(true);
    setTranslationError(false);
    try {
      const translated = await translate(sentence);
      if (activeRequestRef.current === request) {
        onTranslated(sentence, translated.native);
      }
    } catch {
      if (activeRequestRef.current === request) {
        setTranslationError(true);
      }
    } finally {
      if (activeRequestRef.current === request) {
        activeRequestRef.current = null;
        setTranslating(false);
      }
    }
  };

  useEffect(() => {
    translateSentence().catch(() => undefined);
    return () => {
      activeRequestRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Runs once per row on purpose; later requests come from leaving the sentence field.
  }, []);

  return { translating, translationError, translateSentence };
};
