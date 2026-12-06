import { useSyncExternalStore } from 'react';

const COARSE_POINTER = '(pointer: coarse)';

const subscribe = (notify: () => void): (() => void) => {
  const query = globalThis.matchMedia(COARSE_POINTER);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
};

const isCoarseNow = (): boolean =>
  globalThis.matchMedia(COARSE_POINTER).matches;

const onServer = (): boolean => false;

// Whether the device is used by touch, as a phone or a tablet is. There a
// page is added with the camera; at a desk it is a file.
export const useCoarsePointer = (): boolean =>
  useSyncExternalStore(subscribe, isCoarseNow, onServer);
