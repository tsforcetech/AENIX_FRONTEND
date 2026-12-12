import { useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';

/**
 * "Edit" from a list row (UX-006): the row's Edit icon opens the record's detail page with `?edit=true`,
 * and the detail page opens its existing editor once the record has loaded — no second form.
 */
export type EditSearch = { edit?: true };

export const EDIT_SEARCH: EditSearch = { edit: true };

/** Route `validateSearch` for detail pages that accept `?edit=true`. */
export function validateEditSearch(s: Record<string, unknown>): EditSearch {
  return s.edit === true || s.edit === 1 || s.edit === '1' || s.edit === 'true' ? { edit: true } : {};
}

/**
 * Render on a loaded detail page. When the address asks for the editor, calls `onOpen` once (pass undefined
 * when the record may not be edited — the same rule as the page's Edit button) and drops the parameter so a
 * refresh or Back does not reopen it.
 */
export function OpenEditorFromLink({ onOpen }: { onOpen?: () => void }) {
  const search = useSearch({ strict: false }) as { edit?: unknown };
  const navigate = useNavigate();
  const done = useRef(false);
  const wanted = !!search.edit;
  useEffect(() => {
    if (!wanted || done.current) return;
    done.current = true;
    onOpen?.();
    void navigate({
      to: '.',
      search: ((prev: Record<string, unknown>) => ({ ...prev, edit: undefined })) as never,
      replace: true,
    });
  }, [wanted, onOpen, navigate]);
  return null;
}
