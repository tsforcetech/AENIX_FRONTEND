import { ArrowRight } from 'lucide-react';
import { useSearch } from '@tanstack/react-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { OpenEditorFromLink } from '@/shared/ui/edit-link';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog as SharedConfirmDialog } from '@/shared/ui/ConfirmDialog';

/**
 * Small presentation helpers for the live commercial screens (local to this area; candidates for
 * src/shared/ui — see docs/ux/AUDIT-COMMERCIAL.md).
 */

/** "What happens next" guidance under a record's summary. */
export function NextStep({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-info/30 bg-info-subtle px-4 py-3 text-body-s"
    >
      <p className="flex items-start gap-2">
        <ArrowRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-info" />
        <span>{children}</span>
      </p>
      {action}
    </div>
  );
}

/** Empty-list text: a filtered list says so and offers to clear the filters; otherwise the call to action. */
export function emptyText({
  filtered,
  onClear,
  cta,
  hint,
}: {
  filtered: boolean;
  onClear: () => void;
  cta?: ReactNode;
  hint: string;
}): ReactNode {
  if (filtered)
    return (
      <span className="flex flex-col items-center gap-3">
        <span>Nothing matches these filters.</span>
        <Button size="sm" variant="secondary" onClick={onClear}>
          Clear filters
        </Button>
      </span>
    );
  return (
    <span className="flex flex-col items-center gap-3">
      <span>{hint}</span>
      {cta}
    </span>
  );
}

/** Confirmation for an action that cannot be undone from this screen (remove, deactivate). */
export const ConfirmDialog = SharedConfirmDialog;

/**
 * A list row's "Edit" link (`?edit=true`, UX-006) on a record whose editor is its own page (UX-008-B):
 * opens that page in place of the detail entry when the user may edit; otherwise just drops the parameter.
 */
export function EditLinkToPage({ allowed, open }: { allowed: boolean; open: () => void }) {
  const search = useSearch({ strict: false }) as { edit?: unknown };
  const done = useRef(false);
  const wanted = !!search.edit && allowed;
  useEffect(() => {
    if (!wanted || done.current) return;
    done.current = true;
    open();
  }, [wanted, open]);
  return allowed ? null : <OpenEditorFromLink />;
}
