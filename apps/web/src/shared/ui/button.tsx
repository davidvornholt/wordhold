import type { ComponentProps } from 'react';
import { actionClass, type ActionVariant } from './action-styles';
import { EnterGlyph } from './enter-glyph';

type ButtonProps = ComponentProps<'button'> & {
  readonly variant?: ActionVariant;
  // The screen's key: it shows the Enter arrow, and Enter presses it from
  // anywhere on the screen (see screen-keys.ts).
  readonly enter?: boolean;
};

export const Button = ({
  variant = 'primary',
  enter = false,
  className,
  type = 'button',
  children,
  ...props
}: ButtonProps) => (
  <button
    {...props}
    className={actionClass(variant, className)}
    data-enter-key={enter ? '' : undefined}
    // eslint-disable-next-line react/button-has-type -- The type defaults to button.
    type={type}
  >
    {children}
    {enter ? <EnterGlyph /> : null}
  </button>
);
