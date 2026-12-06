import { type ReactNode, useEffect, useRef } from 'react';

type ManagedHeadingProps = {
  readonly children: ReactNode;
  readonly className: string;
};

// Moves keyboard and screen-reader focus to the heading of a newly revealed
// step, so in-page transitions announce themselves like navigations. The
// timeout defers focus until the new subtree has settled. The heading is not
// a control, so it shows no focus ring: the step itself is what appeared.
export const ManagedHeading = ({
  children,
  className,
}: ManagedHeadingProps) => {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const focusTask = globalThis.setTimeout(() => headingRef.current?.focus());
    return () => globalThis.clearTimeout(focusTask);
  }, []);

  return (
    <h2 className={`${className} outline-none`} ref={headingRef} tabIndex={-1}>
      {children}
    </h2>
  );
};
