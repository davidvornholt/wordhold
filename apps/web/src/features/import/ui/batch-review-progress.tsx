import { useId } from 'react';
import { StackFigure } from './stack-figure';

type BatchReviewProgressProps = {
  readonly position: number;
  readonly total: number;
};

// Where this page stands in its stack, drawn as the stack: a solid sheet for
// each page already checked, a heavy outline for the one on screen and a
// light one for those to come. The words beside it say the same.
export const BatchReviewProgress = ({
  position,
  total,
}: BatchReviewProgressProps) => {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-wrap items-center gap-x-4 gap-y-1"
    >
      <h2 className="font-[650]" id={headingId}>
        Seite {position} von {total}
      </h2>
      <StackFigure current={true} done={position - 1} total={total} />
      <p className="text-muted-foreground">
        {position - 1} von {total} geprüft
      </p>
    </section>
  );
};
