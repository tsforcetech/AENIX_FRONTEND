import { X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useDiscardGuard } from './ConfirmDialog';

/**
 * Accessible modal built on the native <dialog> (focus trap + Esc handled by the browser).
 * Entry dialogs (md/lg/xl) open as a full-height drawer from the right, so long forms use the whole
 * screen height and the save bar stays in view (60% of the width on desktop, full width on a phone);
 * small confirmations (sm) stay centred. A md dialog with only a few fields (a reason, a date, a stage, a short action form —
 * e.g. "Deactivate X" with "Reason (optional)") is measured when it opens and shown as a small centred
 * popup instead of a near-empty drawer. An explicit `variant` always wins.
 */
/** A md dialog with this many form fields or fewer (and no table) opens centred. */
export const SMALL_FORM_FIELDS = 6;
const FIELDS =
  'input:not([type=hidden]):not([type=checkbox]):not([type=radio]),select,textarea,[role=combobox]';
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  dirty = false,
  variant,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Unsaved changes: closing (X, Esc) asks "Discard changes?" first. */
  dirty?: boolean;
  /** Defaults to 'drawer' for md/lg/xl and 'center' for sm. */
  variant?: 'drawer' | 'center';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  // Measured once per opening: a md dialog with few fields is a small centred popup.
  const [small, setSmall] = useState(false);
  const measured = useRef(false);
  useLayoutEffect(() => {
    if (!open) {
      measured.current = false;
      return;
    }
    if (measured.current || variant || size !== 'md' || !bodyRef.current) return;
    measured.current = true;
    const b = bodyRef.current;
    const isSmall =
      !b.querySelector('table,[role=table],[role=grid]') &&
      b.querySelectorAll(FIELDS).length <= SMALL_FORM_FIELDS;
    setSmall(isSmall);
  }, [open, variant, size]);
  const drawer = (variant ?? (size === 'sm' || small ? 'center' : 'drawer')) === 'drawer';
  const width =
    size === 'xl' ? 'max-w-5xl' : size === 'lg' ? 'max-w-2xl' : size === 'sm' ? 'max-w-md' : 'max-w-lg';
  const discard = useDiscardGuard(dirty);
  const titleId = useId();
  const descId = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal?.();
    if (!open && el.open) el.close?.();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        // Esc on a dialog with unsaved changes: ask first (forms with a FormFooter handle Esc themselves).
        if (e.target !== e.currentTarget || !dirty) return;
        e.preventDefault();
        discard.guard(onClose);
      }}
      onClose={(e) => {
        // Ignore close events bubbling up from a nested dialog (e.g. an import dialog inside a form dialog).
        if (e.target !== e.currentTarget) return;
        // A dialog hidden on purpose (open → false, e.g. while a follow-up dialog is shown) is not a user close.
        if (!open) return;
        onClose();
      }}
      aria-labelledby={titleId}
      aria-describedby={open && description ? descId : undefined}
      data-drawer={drawer ? '' : undefined}
      className={
        drawer
          ? `my-0 ml-auto mr-0 h-dvh max-h-dvh w-full max-w-none md:w-[80vw] lg:w-[60vw] rounded-none border-l border-border-subtle bg-surface p-0 text-left text-fg shadow-2xl backdrop:bg-black/30 sm:rounded-l-2xl`
          : `m-auto w-[calc(100%-2rem)] ${width} rounded-2xl border border-border-subtle bg-surface p-0 text-left text-fg shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-[2px]`
      }
    >
      {open ? (
        <div className={drawer ? 'flex h-full flex-col' : 'flex max-h-[85dvh] flex-col'}>
          <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-6 py-4">
            <div>
              <h2 id={titleId} className="text-[17px] font-semibold">
                {title}
              </h2>
              {description ? (
                <p id={descId} className="mt-0.5 text-body-s text-fg-muted">
                  {description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => discard.guard(onClose)}
              aria-label="Close dialog"
              className="rounded-md p-1 text-fg-muted hover:bg-surface-muted hover:text-fg"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>
          <div
            ref={bodyRef}
            className={drawer ? 'min-h-0 flex-1 overflow-y-auto px-6 py-5' : 'overflow-y-auto px-6 py-5'}
          >
            {children}
          </div>
          {footer ? (
            <div className="flex justify-end gap-2 border-t border-border-subtle bg-canvas/60 px-6 py-3">
              {footer}
            </div>
          ) : null}
          {dirty ? discard.dialog : null}
        </div>
      ) : null}
    </dialog>
  );
}
