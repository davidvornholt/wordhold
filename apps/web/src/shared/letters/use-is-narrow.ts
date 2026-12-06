import { useSyncExternalStore } from 'react';
import { NARROW_QUERY } from './metrics';

const subscribe = (notify: () => void): (() => void) => {
  const query = globalThis.matchMedia(NARROW_QUERY);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
};

const isNarrowNow = (): boolean => globalThis.matchMedia(NARROW_QUERY).matches;

const onServer = (): boolean => false;

// Whether the window is as narrow as a phone, where standing letters are
// set narrower. What was measured for one width does not fit the other, so
// whatever stands is built again when this changes.
export const useIsNarrow = (): boolean =>
  useSyncExternalStore(subscribe, isNarrowNow, onServer);
