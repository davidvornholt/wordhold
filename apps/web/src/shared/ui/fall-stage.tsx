import { type ReactNode, useEffect, useRef, useState } from 'react';
import { clearFall, createFall, type Fall } from '../letters/fall';
import { FallContext, type FallHandle } from './fall-context';

type FallStageProps = {
  // What is practised, above the floor.
  readonly children: ReactNode;
  // What lies under the floor, such as the shelf of practised words.
  readonly floor: ReactNode;
};

// Room kept free at both ends of the floor, in pixels.
const FLOOR_MARGIN = 8;

// The floor of a practice screen: a rule across the window that letters of
// a wrong answer fall onto. On a wide screen it lies at the bottom of the
// window. On a phone it follows the card, so the keyboard does not cover it.
// The letters fall in a layer fixed to the floor, so they stay lying on it
// when the card above grows. Rendered inside FocusLayout, whose column it
// fills and whose rule it draws across.
export const FallStage = ({ children, floor }: FallStageProps) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const floorRef = useRef<HTMLDivElement>(null);
  const [handle] = useState((): FallHandle => {
    let fall: Fall | undefined;
    return {
      get: () => {
        if (!fall && layerRef.current && floorRef.current) {
          fall = createFall(layerRef.current, floorRef.current, FLOOR_MARGIN);
        }
        return fall;
      },
      clear: () => {
        if (fall) {
          clearFall(fall);
        }
      },
    };
  });

  useEffect(() => handle.clear, [handle]);

  return (
    <FallContext value={handle}>
      {children}
      <div className="mt-16 sm:mt-auto sm:pt-24">
        <div className="relative">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-full h-0"
            ref={layerRef}
          />
          <div className="floor" ref={floorRef} />
        </div>
        {floor}
      </div>
    </FallContext>
  );
};
