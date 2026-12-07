import { prefersReducedMotion } from './engine';

const SINK_MILLISECONDS = 260;
// From rest and ever faster, with no jolt at either end: the word is behind
// the rule before it would have to stop.
const SINK_EASING = 'cubic-bezier(.4,0,1,1)';
// The room, in pixels, for ink that reaches past the sides of the word.
const SIDE_ROOM = 12;
// How far over the word and under its rule a copy is seen, in em: the room
// of a letter that leans or carries an accent, and of a tail.
const HEAD_ROOM = 0.5;
const TAIL_ROOM = 0.4;
// How far a round letter dips under the line it stands on, in em. That is
// no tail, so it is not seen under the rule.
const DIP = 0.03;
// How far past its own height the word sinks, in em.
const SUNK_PAST = 0.12;
// The tails are gone within this share of the time the word takes.
const TAILS_GONE = 0.4;
// What a copy leaves out: the pieces of the page that cover a rule under a
// tail, which lie over no rule here, and the cursor of a line.
const LEFT_OUT = '.tail-gap, .typed-gaps, .typed-caret';

type Stood = {
  readonly word: HTMLElement;
  readonly bounds: DOMRect;
  readonly style: CSSStyleDeclaration;
};

// A copy of the word, seen between two heights of the window and nowhere
// else, that lies exactly over the word. The copy is not where the word
// was, so everything its place gave it is given to it again: its size, its
// color and the room before its first letter.
const copyBetween = (
  { word, bounds, style }: Stood,
  top: number,
  bottom: number,
): { readonly frame: HTMLElement; readonly copy: HTMLElement } => {
  const frame = document.createElement('div');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = `position:fixed;z-index:5;overflow:hidden;pointer-events:none;left:${bounds.left - SIDE_ROOM}px;top:${top}px;width:${bounds.width + 2 * SIDE_ROOM}px;height:${bottom - top}px`;
  const copy = word.cloneNode(true) as HTMLElement;
  copy.removeAttribute('id');
  copy.style.cssText = `position:absolute;inset:${bounds.top - top}px auto auto ${SIDE_ROOM}px;margin:0;visibility:visible;font-size:${style.fontSize};color:${style.color};padding-inline-start:${style.paddingInlineStart}`;
  for (const piece of copy.querySelectorAll(LEFT_OUT)) {
    piece.remove();
  }
  frame.append(copy);
  document.body.append(frame);
  return { frame, copy };
};

// A word leaves by sinking behind the rule it stands on. The word itself is
// taken away by whoever calls; what sinks is a copy of it, which starts
// exactly where the word stands. Above the rule the copy goes down behind
// it. Under the rule nothing can hide a tail, so the tails go down with
// their letters and fade.
export const sinkWord = (word: HTMLElement): void => {
  if (prefersReducedMotion()) {
    return;
  }
  const bounds = word.getBoundingClientRect();
  const style = getComputedStyle(word);
  const size = Number.parseFloat(style.fontSize);
  const stood = { word, bounds, style };
  const sinking = [
    { transform: 'none' },
    { transform: `translateY(${bounds.height + size * SUNK_PAST}px)` },
  ];
  const timing = {
    duration: SINK_MILLISECONDS,
    easing: SINK_EASING,
    fill: 'forwards',
  } as const;
  const above = copyBetween(
    stood,
    bounds.top - size * HEAD_ROOM,
    bounds.bottom,
  );
  const below = copyBetween(
    stood,
    bounds.bottom,
    bounds.bottom + size * TAIL_ROOM,
  );
  // Of the copy under the rule only the tails are seen, however far it has
  // sunk: without this the feet of its letters would follow them into view.
  // What cuts them off moves with the copy, and holds it, so that the copy
  // keeps a cut of its own (a line that scrolls is cut off at its ends).
  const tails = document.createElement('div');
  tails.style.cssText = `position:absolute;inset:0;clip-path:inset(${size * DIP}px 0 0)`;
  below.frame.append(tails);
  tails.append(below.copy);
  const remove = () => {
    above.frame.remove();
    below.frame.remove();
  };
  tails.animate(sinking, timing);
  below.frame.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: SINK_MILLISECONDS * TAILS_GONE,
    fill: 'forwards',
  });
  above.copy.animate(sinking, timing).finished.then(remove, remove);
};
