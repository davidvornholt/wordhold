/*
 * The single source for action styling. A screen has one key, the solid
 * block that moves it on, and every other action is an underlined link, so
 * what to press next never has to be looked for. Every button and
 * link-as-button composes these classes.
 */
// A label that takes a second line reads from the left, on a button as on a
// link.
const base =
  'inline-flex items-center gap-2 text-start *:shrink-0 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ring';

// Every action is a 44px touch target, except a link set inside fine print,
// which keeps the 24px minimum so it does not stretch its line.
const touchTarget = 'min-h-11';

const link = `${touchTarget} font-[650] underline decoration-2 underline-offset-2 hover:decoration-4 disabled:font-normal disabled:text-muted-foreground disabled:no-underline`;

const variants = {
  // The key. It goes down when pressed. Where it cannot be pressed yet it
  // is hollow: an outline in place of the block.
  primary:
    'min-h-12 justify-center gap-3.5 whitespace-nowrap bg-primary py-3.5 pr-4.5 pl-5 font-bold text-[1.0625rem] text-primary-foreground leading-none active:translate-y-[3px] disabled:bg-transparent disabled:text-muted-foreground disabled:shadow-[inset_0_0_0_2.5px_var(--input)] disabled:active:translate-y-0 sm:text-lg',
  quiet: link,
  'quiet-muted': `${touchTarget} text-muted-foreground underline decoration-2 underline-offset-2 hover:text-foreground disabled:no-underline`,
  // A square, unlabelled glyph; callers give it an aria-label and a title.
  icon: `${touchTarget} min-w-11 justify-center hover:bg-accent disabled:text-muted-foreground disabled:hover:bg-transparent`,
  'fine-print':
    'min-h-6 text-muted-foreground text-sm underline underline-offset-2 hover:text-foreground disabled:no-underline',
} as const;

export type ActionVariant = keyof typeof variants;

export const actionClass = (
  variant: ActionVariant,
  className?: string,
): string =>
  className === undefined
    ? `${base} ${variants[variant]}`
    : `${base} ${variants[variant]} ${className}`;
