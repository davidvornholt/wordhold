import { type ComponentPropsWithRef, useEffect, useRef } from 'react';

// The native controls keep their semantics; only the drawing is replaced so
// both marks share the theme's square geometry. The check and the dot render
// as sibling marks because replaced inputs cannot carry pseudo-elements.
const boxClass =
  'peer size-5 appearance-none border-2 border-input bg-transparent focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ring disabled:opacity-50';

// A ticked box is a solid square. Its fill is drawn under a transparent
// edge, since an edge in the fill's own color would not be told from it.
const tickedClass =
  'checked:border-transparent checked:bg-primary indeterminate:border-transparent indeterminate:bg-primary';

// The wrapper is fixed to the box size so a stretching flex parent cannot
// pull the absolutely centered mark away from the box.
const wrapperClass = (className: string | undefined) =>
  className === undefined
    ? 'relative inline-flex size-5 shrink-0'
    : `relative inline-flex size-5 shrink-0 ${className}`;

type ControlProps = Omit<
  ComponentPropsWithRef<'input'>,
  'className' | 'type'
> & {
  readonly className?: string;
};

type CheckboxProps = ControlProps & {
  readonly indeterminate?: boolean;
};

export const Checkbox = ({
  className,
  indeterminate = false,
  ref,
  ...props
}: CheckboxProps) => {
  const controlRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (controlRef.current !== null) {
      controlRef.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  return (
    <span className={wrapperClass(className)}>
      <input
        {...props}
        className={`${boxClass} ${tickedClass}`}
        ref={(node) => {
          controlRef.current = node;
          if (typeof ref === 'function') {
            ref(node);
          } else if (ref !== null && ref !== undefined) {
            ref.current = node;
          }
        }}
        type="checkbox"
      />
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 m-auto hidden size-3.5 text-primary-foreground peer-checked:block peer-disabled:opacity-50"
        fill="none"
        viewBox="0 0 14 14"
      >
        <path d="M2 7.5 5.5 11 12 3.5" stroke="currentColor" strokeWidth="2" />
      </svg>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 m-auto hidden h-0.5 w-3 bg-primary-foreground peer-indeterminate:block peer-disabled:opacity-50"
      />
    </span>
  );
};

export const RadioButton = ({ className, ...props }: ControlProps) => (
  <span className={wrapperClass(className)}>
    <input
      {...props}
      className={`${boxClass} checked:border-primary`}
      type="radio"
    />
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 m-auto hidden size-2.5 bg-primary peer-checked:block peer-disabled:opacity-50"
    />
  </span>
);
