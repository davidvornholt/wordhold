import { prefersReducedMotion } from './engine';
import type { WordBody } from './word';
import { pushWord } from './word-moves';

// Where a word stood before it moved to another place on the page: its left
// edge and its baseline in the window, and the size of its letters.
export type Stood = {
  readonly left: number;
  readonly baseline: number;
  readonly size: number;
};

export const whereStands = (element: HTMLElement): Stood => {
  const bounds = element.getBoundingClientRect();
  return {
    left: bounds.left,
    baseline: bounds.bottom,
    size: Number.parseFloat(getComputedStyle(element).fontSize),
  };
};

const RISE_MILLISECONDS = 520;
const MILLISECONDS_BETWEEN = 55;
const LANDING_PUSH = 0.5;

export type Riser = {
  // The element that moves: the word with the rule it stands on.
  readonly element: HTMLElement;
  // The word itself, whose box ends at its baseline.
  readonly word: HTMLElement;
  readonly from: Stood;
  // Rocks the word as it lands, if its letters stand by then.
  readonly body: () => WordBody | undefined;
};

// Words move from where they stood to where they stand now, one after
// another, growing or shrinking on the way, and rock as they arrive.
export const riseFrom = (risers: ReadonlyArray<Riser>): void => {
  if (prefersReducedMotion()) {
    return;
  }
  for (const [position, riser] of risers.entries()) {
    const now = whereStands(riser.word);
    const scale = riser.from.size / now.size;
    const start = `translate(${(riser.from.left - now.left).toFixed(1)}px,${(riser.from.baseline - now.baseline).toFixed(1)}px) scale(${scale.toFixed(4)})`;
    const origin = `0 ${(now.baseline - riser.element.getBoundingClientRect().top).toFixed(1)}px`;
    riser.element
      .animate(
        [
          { transformOrigin: origin, transform: start },
          { transformOrigin: origin, transform: 'none' },
        ],
        {
          duration: RISE_MILLISECONDS,
          delay: position * MILLISECONDS_BETWEEN,
          easing: 'cubic-bezier(.3,.7,.2,1)',
          fill: 'backwards',
        },
      )
      .finished.then(
        () => {
          const body = riser.body();
          if (body) {
            pushWord(body, LANDING_PUSH);
          }
        },
        () => undefined,
      );
  }
};
