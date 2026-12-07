import { useEffect, useState } from 'react';

// A server usually answers before the eye has read "Wird geprüft …". A key
// that changes its words and its look for so short a wait only flickers, so
// a wait is shown once it has lasted this long.
const PATIENCE_MILLISECONDS = 400;

// Whether a wait has lasted long enough to be shown. What must not happen
// twice during the wait has to be refused by other means: until it shows,
// the page looks as if nothing were pending. A wait that is usually long,
// such as for a model to read an answer, is shown from its start
// (`showImmediately`): nothing changing for a moment after the key reads
// as a key that was not taken.
export const useLingering = (
  waiting: boolean,
  showImmediately = false,
): boolean => {
  const [lingering, setLingering] = useState(false);
  useEffect(() => {
    if (!waiting) {
      return;
    }
    const timer = globalThis.setTimeout(
      () => setLingering(true),
      PATIENCE_MILLISECONDS,
    );
    return () => {
      globalThis.clearTimeout(timer);
      setLingering(false);
    };
  }, [waiting]);
  return waiting && (showImmediately || lingering);
};
