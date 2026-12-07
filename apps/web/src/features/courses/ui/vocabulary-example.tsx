import type { LanguageCode } from '@wordhold/db/schema/courses';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../shared/ui/button';
import { faultClass } from '../../../shared/ui/fault-styles';
import type { VocabularyEntry } from '../schemas/course-units';

type VocabularyExampleProps = {
  readonly entry: VocabularyEntry;
  readonly targetLanguage: LanguageCode;
  readonly generate: () => Promise<NonNullable<VocabularyEntry['example']>>;
};

export const VocabularyExample = ({
  entry,
  targetLanguage,
  generate,
}: VocabularyExampleProps) => {
  const [example, setExample] = useState(entry.example);
  const [generated, setGenerated] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [failed, setFailed] = useState(false);
  const generatedResultRef = useRef<HTMLDivElement>(null);

  // The generated sentence replaces the button that had focus.
  useEffect(() => {
    if (generated) {
      generatedResultRef.current?.focus();
    }
  }, [generated]);

  if (example !== null) {
    return (
      <div
        className="flex flex-col focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-3"
        ref={generatedResultRef}
        role={generated ? 'status' : undefined}
        tabIndex={generated ? -1 : undefined}
      >
        <p className="eyebrow">Beispielsatz</p>
        <p className="font-[650] text-lg" lang={targetLanguage}>
          {example.targetText}
        </p>
        {example.nativeText === null ? null : (
          <p className="text-muted-foreground">{example.nativeText}</p>
        )}
        {example.source === 'generated' ? (
          <p className="pt-1 text-muted-foreground text-sm">Mit KI erzeugt</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        disabled={generating}
        onClick={async () => {
          setGenerating(true);
          setFailed(false);
          try {
            setExample(await generate());
            setGenerated(true);
          } catch {
            setFailed(true);
          } finally {
            setGenerating(false);
          }
        }}
        variant="quiet"
      >
        {generating ? 'Satz wird erzeugt …' : 'Beispielsatz erzeugen'}
      </Button>
      {failed ? (
        <p className={faultClass} role="alert">
          Der Beispielsatz konnte nicht erzeugt werden. Versuche es noch einmal.
        </p>
      ) : null}
    </div>
  );
};
