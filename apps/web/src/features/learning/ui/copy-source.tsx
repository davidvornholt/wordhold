import { cardAnswer } from '../../../shared/practice/card-texts';
import { KeyPointList } from '../../../shared/ui/key-point-list';
import type { LearnItem } from '../schemas/learning-models';

// A definition is shown to be copied, with what it must state once known. A
// text is shown to be copied. Both keep their own line breaks and stand
// above the page they are copied onto.
export const CopySource = ({
  item,
  kind,
  definitionId,
}: {
  readonly item: LearnItem;
  readonly kind: 'terms' | 'texts';
  readonly definitionId: string;
}) => (
  <div className="flex flex-col gap-6">
    <p
      className="max-w-[44em] whitespace-pre-line text-lg leading-8"
      id={definitionId}
    >
      {cardAnswer(item)}
    </p>
    {kind === 'terms' && item.keyPoints !== null ? (
      <KeyPointList
        items={item.keyPoints.map((text) => ({ text, covered: null }))}
        titled={true}
      />
    ) : null}
  </div>
);
