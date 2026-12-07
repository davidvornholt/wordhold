import type { ReactNode } from 'react';
import { Rail } from '../../../shared/ui/card-rail';
import { Figure } from '../../../shared/ui/figure';

type RoundOutcomeProps = {
  // Cards answered right the first time they were asked.
  readonly firstTry: number;
  // Cards answered right once they came again.
  readonly afterMistakes: number;
  // The cards that were asked.
  readonly total: number;
  // A figure that is no share of the round's cards, such as the words that
  // are newly known.
  readonly children?: ReactNode;
};

// How a round went, across from its heading: a rail in the textures of the
// one a running round shows, and the counts it draws. It is solid for the
// cards that were right at once, broken for those that took a second try,
// and faint for those that are not right yet.
export const RoundOutcome = ({
  firstTry,
  afterMistakes,
  total,
  children,
}: RoundOutcomeProps) => (
  <div className="flex flex-col gap-5">
    <Rail
      broken={afterMistakes}
      className="w-full"
      faint={total - firstTry - afterMistakes}
      solid={firstTry}
    />
    <dl className="flex flex-wrap gap-x-11 gap-y-6">
      <Figure
        label="Auf Anhieb richtig"
        mark="solid"
        value={String(firstTry)}
      />
      <Figure
        label="Nach Fehlern richtig"
        mark="broken"
        value={String(afterMistakes)}
      />
      {children}
    </dl>
  </div>
);
