import type { ComponentProps } from 'react';

// A notice beside a thin bar: something went well, or an aside.
const beside = 'flex flex-col gap-3 border-s-(length:--rule-thin) py-0.5 ps-4';

// A notice that needs attention. There is one ink and no warning color, so
// it is marked by form: a solid block with an exclamation mark stands in
// front of it, and everything it says is set beside that mark. The mark is
// drawn only, so its alternative text is empty.
const marked =
  "grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-3 *:col-start-2 before:col-start-1 before:row-start-1 before:grid before:size-6 before:place-items-center before:bg-foreground before:font-extrabold before:text-background before:text-sm before:leading-none before:content-['!'_/_'']";

/*
 * The tones differ in form: a notice that something went well or is an
 * aside stands beside a bar, one that needs attention stands behind a solid
 * mark, and a failure is also set heavy.
 */
const tones = {
  positive: `${beside} border-foreground`,
  neutral: `${beside} border-border`,
  warning: marked,
  destructive: `${marked} font-[650]`,
} as const;

type CalloutProps = ComponentProps<'div'> & {
  readonly tone: keyof typeof tones;
};

export const Callout = ({ tone, className, ...props }: CalloutProps) => (
  <div
    {...props}
    className={
      className === undefined ? tones[tone] : `${tones[tone]} ${className}`
    }
  />
);
