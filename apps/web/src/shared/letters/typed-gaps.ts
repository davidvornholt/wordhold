import { tailOf } from './ink';

// A stretch of the rule that gives way, from the start of the text.
type Gap = { readonly from: string; to: string };

const em = (length: number): string => `${length.toFixed(3)}em`;

// What is left of the rule between two tails this far apart goes too where
// it would read as a dash of its own (--tail-least in letters.css): a gap
// from where the gap of the first tail ends, as long as that stretch or
// not at all.
const dashBetween = (first: number, second: number): Gap => {
  const start = `calc(${em(first)} + var(--tail-air))`;
  const stretch = `(${em(second - first)} - 2 * var(--tail-air))`;
  return {
    from: start,
    to: `calc(${start} + min(${stretch}, max(0px, (var(--tail-least) - ${stretch}) * 9999)))`,
  };
};

// The tail of a typed letter.
type Hanging = {
  // Between where its ink lies, from the start of the text, in em.
  readonly from: number;
  readonly to: number;
  // Nothing of the letter stands before the tail, or after it.
  readonly opens: boolean;
  readonly closes: boolean;
  // The letter before, across any spaces, has a tail too.
  readonly follows: boolean;
};

// The tails of the drawn text, measured where it draws each letter. All of
// it is in em, so it holds when the line sets its letters smaller.
const hangingTails = (
  drawn: Node,
  origin: number,
  text: string,
  size: number,
): ReadonlyArray<Hanging> => {
  const hanging: Array<Hanging> = [];
  const letter = document.createRange();
  let offset = 0;
  let follows = false;
  for (const character of text) {
    const tail = tailOf(character);
    if (tail) {
      letter.setStart(drawn, offset);
      letter.setEnd(drawn, offset + character.length);
      const left = (letter.getBoundingClientRect().left - origin) / size;
      hanging.push({
        from: left + tail.left,
        to: left + tail.right,
        opens: tail.opens,
        closes: tail.closes,
        follows,
      });
    }
    if (character !== ' ') {
      follows = tail !== undefined;
    }
    offset += character.length;
  }
  return hanging;
};

// Where the rule gives way: around every tail, with the air it keeps. Two
// tails with nothing of a letter between them share one gap.
const gapsOf = (hanging: ReadonlyArray<Hanging>): ReadonlyArray<Gap> => {
  const gaps: Array<Gap> = [];
  let before: Hanging | undefined;
  for (const tail of hanging) {
    const end = `calc(${em(tail.to)} + var(--tail-air))`;
    const last = tail.follows ? gaps.at(-1) : undefined;
    if (last && before?.closes && tail.opens) {
      last.to = end;
    } else {
      if (last && before) {
        gaps.push(dashBetween(before.to, tail.from));
      }
      gaps.push({ from: `calc(${em(tail.from)} - var(--tail-air))`, to: end });
    }
    before = tail;
  }
  return gaps;
};

// Paint the rule over wherever a tail of the drawn text hangs: `drawn` is
// the element the text is set in, and `cover` what lies over the rule.
export const layGaps = (drawn: HTMLElement, cover: HTMLElement): void => {
  const text = drawn.textContent ?? '';
  const size = Number.parseFloat(getComputedStyle(drawn).fontSize);
  const gaps =
    drawn.firstChild && size > 0
      ? gapsOf(
          hangingTails(
            drawn.firstChild,
            drawn.getBoundingClientRect().left,
            text,
            size,
          ),
        )
      : [];
  // The cover begins --typed-room before the text (typed-gaps).
  const stops = gaps.flatMap(({ from, to }) => {
    const start = `calc(var(--typed-room) + ${from})`;
    const end = `calc(var(--typed-room) + ${to})`;
    return [
      `transparent ${start}`,
      `var(--tail-ground) ${start} ${end}`,
      `transparent ${end}`,
    ];
  });
  cover.style.backgroundImage =
    stops.length === 0
      ? 'none'
      : `linear-gradient(to right,${stops.join(',')})`;
};
