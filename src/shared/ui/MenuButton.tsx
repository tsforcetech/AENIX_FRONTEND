import { ChevronDown } from 'lucide-react';
import { Fragment, useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { usePopover } from '@/shared/layout/usePopover';
import { buttonClasses } from './Button';

export interface MenuItem {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  /** Destructive (Cancel document, Delete …): shown in red after a divider. */
  danger?: boolean;
  /** Draw a divider above this item (groups print / export / workflow items). */
  divider?: boolean;
  /** Why the item is disabled (shown as a tooltip). */
  title?: string;
}

/**
 * Small accessible action menu (menu button pattern): Enter/Space opens it with focus on the first item,
 * arrow keys move, Escape closes and returns focus to the button.
 */
export function MenuButton({
  label,
  items,
  icon,
  ariaLabel,
  iconOnly,
  variant = 'secondary',
  size = 'md',
  busy,
  chevron = true,
}: {
  label: string;
  items: MenuItem[];
  icon?: ReactNode;
  ariaLabel?: string;
  iconOnly?: boolean;
  variant?: 'secondary' | 'ghost' | 'primary';
  size?: 'sm' | 'md';
  busy?: boolean;
  /** Show the drop-down chevron (off for icon-only "More" buttons). */
  chevron?: boolean;
}) {
  const { open, setOpen, ref } = usePopover<HTMLDivElement>();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();
  }, [open]);
  const move = (e: KeyboardEvent) => {
    const all = Array.from(
      menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [],
    );
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') all[(i + 1) % all.length]?.focus();
    else if (e.key === 'ArrowUp') all[(i - 1 + all.length) % all.length]?.focus();
    else if (e.key === 'Home') all[0]?.focus();
    else if (e.key === 'End') all[all.length - 1]?.focus();
    else if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false);
      if (e.key === 'Escape') button.current?.focus();
      return;
    } else return;
    e.preventDefault();
  };
  return (
    <div ref={ref} className="relative inline-block" data-print-hide="">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={ariaLabel}
        aria-busy={busy || undefined}
        disabled={busy}
        onClick={() => setOpen(!open)}
        className={buttonClasses(variant, size, iconOnly ? 'px-2' : undefined)}
      >
        {icon}
        {iconOnly ? null : label}
        {chevron ? <ChevronDown aria-hidden="true" className="!size-3.5 opacity-70" /> : null}
      </button>
      {open ? (
        <div
          ref={menu}
          id={id}
          role="menu"
          aria-label={ariaLabel ?? label}
          tabIndex={-1}
          onKeyDown={move}
          className="absolute right-0 z-40 mt-1 min-w-52 rounded-xl border border-border-subtle bg-surface p-1.5 text-left shadow-2xl"
        >
          {items.map((it, i) => (
            <Fragment key={it.label}>
              {i > 0 && (it.divider || (it.danger && !items[i - 1]?.danger)) ? (
                <div role="separator" className="my-1 border-t border-border-subtle" />
              ) : null}
              <button
                type="button"
                role="menuitem"
                disabled={it.disabled}
                title={it.title}
                onClick={() => {
                  setOpen(false);
                  it.onSelect();
                }}
                className={`block w-full rounded-lg px-3 py-2 text-left text-body-s hover:bg-surface-muted focus-visible:bg-surface-muted disabled:opacity-50 ${it.danger ? 'text-danger hover:bg-danger-subtle' : 'text-fg'}`}
              >
                {it.label}
              </button>
            </Fragment>
          ))}
        </div>
      ) : null}
    </div>
  );
}
