import { EyeOffIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type CoveredWhileWritingProps = {
  readonly covered: boolean;
  // What is said in place of the contents while they are covered.
  readonly note: string;
  readonly className?: string;
  readonly children: ReactNode;
};

// Something that shows the word a learner is writing from memory. While they
// write it is covered in place rather than removed: its contents fade out
// and a line saying why fades in after them, so nothing moves, the two never
// show over each other, and the empty space does not look like a fault.
export const CoveredWhileWriting = ({
  covered,
  note,
  className = '',
  children,
}: CoveredWhileWritingProps) => (
  <div className="grid">
    <div
      className={`col-start-1 row-start-1 grid transition-[opacity,visibility] ${className} ${covered ? 'invisible opacity-0 duration-(--motion-fast)' : 'delay-(--motion-fast)'}`}
    >
      {children}
    </div>
    <p
      className={`col-start-1 row-start-1 flex items-center gap-2 self-center text-muted-foreground text-sm transition-[opacity,visibility] ${covered ? 'delay-(--motion-fast)' : 'invisible opacity-0 duration-(--motion-fast)'}`}
    >
      <EyeOffIcon aria-hidden={true} className="size-4 shrink-0" />
      {note}
    </p>
  </div>
);
