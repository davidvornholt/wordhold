import { focusRing } from '../../../shared/ui/field-styles';

// A small action in the margin of a ledger row.
export const rowActionClass = `inline-grid place-items-center text-muted-foreground hover:bg-accent hover:text-foreground disabled:hover:bg-transparent ${focusRing}`;

// An action a row rarely needs stays out of sight until the row is pointed
// at or worked in, so twelve rows do not show twelve copies of it. Where
// nothing can point, it is always there.
export const rowRevealClass =
  'pointer-fine:opacity-0 transition-opacity focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100';
