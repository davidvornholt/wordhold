import { prefersReducedMotion } from './engine';
import type { DropIn } from './word-moves';

// About how long a letter takes to land once it has started to fall, and the
// shortest time a rule is drawn in, so that it never only flashes: seconds.
const LANDING = 0.1;
const SHORTEST = 0.14;

// The rule under a word that drops in comes with its letters: it is drawn
// from the left, a little ahead of where they land. The shelf paints its
// rule as a background so that this can be done (shelf in styles.css). Only
// the shelf of this one word is drawn in, which the word is a child of. A
// rule that carries more, such as the shelf of practised words, is part of
// the page and stays.
export const drawShelfIn = (
  letters: HTMLElement,
  drop: DropIn,
  count: number,
): void => {
  const shelf = letters.closest('.word')?.parentElement;
  if (!shelf?.classList.contains('shelf') || prefersReducedMotion()) {
    return;
  }
  const style = getComputedStyle(shelf);
  const rule = style.borderBottomWidth;
  shelf.animate(
    { backgroundSize: [`0% ${rule}`, `100% ${rule}`] },
    {
      delay: drop.delay * 1000,
      duration: Math.max(SHORTEST, count * drop.stagger + LANDING) * 1000,
      easing: style.getPropertyValue('--motion-ease').trim() || 'ease-out',
      // Not drawn while the word waits for its turn.
      fill: 'backwards',
    },
  );
};
