import {
  type KeyboardEvent,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { actionClass } from './action-styles';
import { Button } from './button';

export type ActionMenuItem = {
  readonly label: string;
  readonly onSelect: () => void;
  readonly destructive?: boolean;
  readonly opensDialog?: boolean;
  // Shown but not chosen, so the menu keeps its shape and the keyboard can
  // still move over it.
  readonly disabled?: boolean;
};

type ActionMenuProps = {
  readonly label: string;
  readonly items: ReadonlyArray<ActionMenuItem>;
  // A dialog opened from the menu returns focus here, because the item that
  // opened it is unmounted by then.
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
};

const nextIndex = (
  key: string,
  current: number,
  count: number,
): number | null => {
  switch (key) {
    case 'ArrowDown':
    case 'ArrowRight':
      return (current + 1) % count;
    case 'ArrowUp':
    case 'ArrowLeft':
      return (current - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
};

// The further actions of a bar at the bottom of the window. They open as a
// strip of links above the bar and as wide as it, on the page's ground. The
// strip covers the bar's rule with its own, so the bar looks grown by a
// line and nothing floats over the page as a box. The bar has to be
// positioned, since the strip is placed against it.
export const ActionMenu = ({ label, items, triggerRef }: ActionMenuProps) => {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    // Not on blur: Safari doesn't focus a clicked button, so a click on the
    // trigger would close the menu and then reopen it.
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !rootRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeOnOutsidePress);
    return () =>
      document.removeEventListener('pointerdown', closeOnOutsidePress);
  }, [open]);

  const closeToTrigger = () => {
    triggerRef.current?.focus();
    setOpen(false);
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') {
      // Tabbing then continues from the trigger, since the focused item is about
      // to unmount.
      closeToTrigger();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      closeToTrigger();
      return;
    }
    const elements = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    );
    const next = nextIndex(
      event.key,
      elements.indexOf(event.target as HTMLElement),
      elements.length,
    );
    if (next !== null) {
      event.preventDefault();
      elements[next]?.focus();
    }
  };

  return (
    <div ref={rootRef}>
      <Button
        aria-controls={open ? menuId : undefined}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => (open ? closeToTrigger() : setOpen(true))}
        ref={triggerRef}
        variant="quiet"
      >
        {label}
      </Button>
      {open ? (
        <div
          aria-label={label}
          className="ground-across before:floor absolute inset-x-0 bottom-full flex animate-appear flex-wrap justify-end gap-x-7 pt-2 before:absolute before:inset-x-0 before:bottom-full"
          id={menuId}
          onKeyDown={onMenuKeyDown}
          ref={menuRef}
          role="menu"
          tabIndex={-1}
        >
          {items.map((item) => (
            <button
              aria-disabled={item.disabled === true ? true : undefined}
              aria-haspopup={item.opensDialog === true ? 'dialog' : undefined}
              className={actionClass(
                'quiet',
                'aria-disabled:font-normal aria-disabled:text-muted-foreground aria-disabled:no-underline',
              )}
              key={item.label}
              onClick={() => {
                if (item.disabled === true) {
                  return;
                }
                setOpen(false);
                item.onSelect();
              }}
              role="menuitem"
              tabIndex={-1}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};
