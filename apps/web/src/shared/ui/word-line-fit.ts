import { useLayoutEffect, useRef, useState } from 'react';
import { lettersLoaded, whenLettersReady } from '../letters/metrics';

// Smaller than the word the card asks for, which stands above the line.
export const lineSize =
  '[--word-max:2.5rem] [--word-min:1.75rem] sm:[--word-max:clamp(3rem,9.5svh,4.75rem)]';

// The size, in px, a text is drawn at to measure its width in em.
const PROBE_SIZE = 100;

// Where a text typed on the line starts, in em (--line-indent in
// letters.css).
const LINE_INDENT = 0.05;

// Whether a typed text fits a word line as wide as this element at the
// line's smallest size, as the browser draws it there: if not, its field
// scrolled while it was typed.
const typedFits = (element: HTMLElement, text: string): boolean => {
  const limits = document.createElement('span');
  limits.className = lineSize;
  limits.style.cssText =
    'position:absolute;visibility:hidden;height:var(--word-min)';
  const drawn = document.createElement('span');
  drawn.className = 'word typed-text';
  drawn.textContent = text;
  drawn.style.cssText = `position:absolute;visibility:hidden;margin:0;padding:0;font-size:${PROBE_SIZE}px`;
  element.append(limits, drawn);
  const smallest = Number.parseFloat(getComputedStyle(limits).height);
  const width =
    (drawn.getBoundingClientRect().width / PROBE_SIZE + LINE_INDENT) * smallest;
  limits.remove();
  drawn.remove();
  return width <= element.clientWidth;
};

// Whether a typed text fits a word line as wide as the element given the
// returned ref, measured in the typeface before the element is painted and
// again whenever its width changes.
export const useTypedFits = <Element extends HTMLElement>(text: string) => {
  const ref = useRef<Element>(null);
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }
    let live = true;
    const measure = () => {
      if (live) {
        setFits(typedFits(element, text));
      }
    };
    const observer = new ResizeObserver(measure);
    const start = () => {
      measure();
      observer.observe(element);
    };
    if (lettersLoaded(text)) {
      start();
    } else {
      whenLettersReady(text, start);
    }
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [text]);
  return { ref, fits };
};
