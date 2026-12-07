// How the stretches of a rail are drawn. What each one stands for is said
// where the rail is drawn.
export const stretchTexture = {
  solid: 'bg-foreground',
  broken:
    'bg-[repeating-linear-gradient(to_right,var(--foreground)_0_3px,transparent_3px_6px)]',
  faint: 'bg-border',
} as const;
