import { createLink } from '@tanstack/react-router';
import type { ComponentPropsWithRef } from 'react';
import { type ActionVariant, actionClass } from './action-styles';
import { EnterGlyph } from './enter-glyph';

type ActionAnchorProps = ComponentPropsWithRef<'a'> & {
  readonly variant?: ActionVariant;
  // The screen's key, as on Button.
  readonly enter?: boolean;
};

// A router link styled exactly like a Button, so links that act as buttons
// and real buttons are indistinguishable to the eye and to the keyboard.
export const ActionLink = createLink(
  ({
    variant = 'primary',
    enter = false,
    className,
    children,
    ...props
  }: ActionAnchorProps) => (
    <a
      {...props}
      className={actionClass(variant, className)}
      data-enter-key={enter ? '' : undefined}
    >
      {children}
      {enter ? <EnterGlyph /> : null}
    </a>
  ),
);
