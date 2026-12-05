import { type ReactNode, useId } from 'react';
import {
  bodyTextClass,
  sectionHeadingClass,
  sectionTextClass,
} from '../../../shared/ui/page-styles';

type ExtraProps = {
  readonly heading: string;
  readonly children: ReactNode;
  readonly action: ReactNode;
};

const Extra = ({ heading, children, action }: ExtraProps) => {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col items-start gap-1"
    >
      <h2 className={sectionHeadingClass} id={headingId}>
        {heading}
      </h2>
      <p className={sectionTextClass}>{children}</p>
      {action}
    </section>
  );
};

type PlaceExtrasProps = {
  // The language the sentences are translated into, as in "auf Englisch".
  readonly languageLabel: string;
  // Opens the sentence practice; null while no word here is learned yet.
  readonly sentenceAction: ReactNode | null;
  // Opens the lists of synonyms and antonyms; null while there are no
  // words here.
  readonly relationsAction: ReactNode | null;
};

// What else a book's or unit's words can be used for, beside the plan:
// translating sentences, which leaves the schedule untouched, and the
// synonyms and antonyms that are learned for a test alongside the words.
export const PlaceExtras = ({
  languageLabel,
  sentenceAction,
  relationsAction,
}: PlaceExtrasProps) =>
  sentenceAction === null && relationsAction === null ? null : (
    <div className={`grid gap-x-14 gap-y-7 lg:grid-cols-2 ${bodyTextClass}`}>
      {sentenceAction === null ? null : (
        <Extra action={sentenceAction} heading="Satzübung">
          Übersetze Beispielsätze zu Wörtern, die du schon kennengelernt hast,
          auf {languageLabel}. Die KI prüft deine Übersetzung; Lernstand und
          Termine bleiben unverändert.
        </Extra>
      )}
      {relationsAction === null ? null : (
        <Extra action={relationsAction} heading="Synonyme und Gegenteile">
          Trage ein, welche Synonyme und Gegenteile du zu den Wörtern lernen
          sollst, oder lass dir fehlende vorschlagen.
        </Extra>
      )}
    </div>
  );
