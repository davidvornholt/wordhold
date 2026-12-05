import type { ReactNode } from 'react';
import { useRef } from 'react';
import { useFloorRoom } from './use-floor-room';

type StartStageProps = {
  // What stands above the floor: today's state and the fragile words.
  readonly children: ReactNode;
  readonly floor: ReactNode;
};

// The first screen of the overview: as high as the window on a wide
// screen, with the floor of the courses at its bottom.
export const StartStage = ({ children, floor }: StartStageProps) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const floorRef = useRef<HTMLDivElement>(null);
  useFloorRoom({ stageRef, topRef, floorRef });
  return (
    <div
      className="flex flex-col [--heap-h:6.25rem] sm:min-h-[calc(100svh-10rem)]"
      ref={stageRef}
    >
      <div className="page-column flex flex-col" ref={topRef}>
        {children}
      </div>
      <div className="mt-auto pt-7 sm:pt-6" ref={floorRef}>
        {floor}
      </div>
    </div>
  );
};
