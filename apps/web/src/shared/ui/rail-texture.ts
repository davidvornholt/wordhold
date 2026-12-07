// How a stretch of a rail is drawn: solid for cards done with, broken for
// cards that were missed, faint for cards still open.
export const stretchTexture = {
  solid: 'bg-foreground',
  broken:
    'bg-[repeating-linear-gradient(to_right,var(--foreground)_0_3px,transparent_3px_6px)]',
  faint: 'bg-border',
} as const;
