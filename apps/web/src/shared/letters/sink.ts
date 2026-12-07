import { prefersReducedMotion } from './engine';

const SINK_MILLISECONDS = 170;
// Room beside the word, so letters that lean are not cut off.
const SIDE_ROOM = 12;

// A finished word leaves by sinking behind the edge of the rule it stands
// on. The word itself may be taken off the page at once: a copy of it
// sinks, cut off at the rule, and a letter still hollow is filled first.
// The copy stands on no rule, so it needs no gaps for its tails.
export const sinkWord = (word: HTMLElement): void => {
  if (prefersReducedMotion()) {
    return;
  }
  const bounds = word.getBoundingClientRect();
  const size = Number.parseFloat(getComputedStyle(word).fontSize);
  const top = bounds.top - size * 0.5;
  const edge = document.createElement('div');
  edge.setAttribute('aria-hidden', 'true');
  edge.style.cssText = `position:fixed;z-index:5;overflow:hidden;pointer-events:none;left:${bounds.left - SIDE_ROOM}px;top:${top}px;width:${bounds.width + 2 * SIDE_ROOM}px;height:${bounds.bottom - top}px`;
  const copy = word.cloneNode(true) as HTMLElement;
  copy.removeAttribute('id');
  copy.style.cssText = `position:absolute;left:${SIDE_ROOM}px;bottom:0;margin:0;font-size:${size}px`;
  for (const letter of copy.querySelectorAll('.letter-hollow')) {
    letter.classList.remove('letter-hollow');
  }
  for (const gap of copy.querySelectorAll('.tail-gap')) {
    gap.remove();
  }
  edge.append(copy);
  document.body.append(edge);
  const remove = () => edge.remove();
  copy
    .animate(
      [
        { transform: 'none' },
        { transform: `translateY(${bounds.height + size * 0.12}px)` },
      ],
      {
        duration: SINK_MILLISECONDS,
        easing: 'cubic-bezier(.5,0,.9,.5)',
        fill: 'forwards',
      },
    )
    .finished.then(remove, remove);
};
