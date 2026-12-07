import { createContext, use } from 'react';
import type { Fall } from '../letters/fall';

export type FallHandle = {
  // The fall of the stage, once the stage is on the page.
  readonly get: () => Fall | undefined;
  // Takes away what lies on the floor.
  readonly clear: () => void;
};

export const FallContext = createContext<FallHandle | null>(null);

// Where letters fall on this screen, or null where nothing can fall.
export const useFall = (): FallHandle | null => use(FallContext);
