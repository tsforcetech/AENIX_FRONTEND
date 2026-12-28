import { useQueryClient } from '@tanstack/react-query';
import { useBlocker } from '@tanstack/react-router';
import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { api } from '@/shared/api/http';
import { userMessageFor } from '@/shared/api/problem-details';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { comKey } from './commercial-api';
import { planDocEdit, progressLabel, runDocEdit, type EditRequest, type EditStep } from './doc-edit-sequence';
import { lineEdits, markSaved, type PricedLine } from './PricedLines';

/**
 * DOC-EDIT-1: the state behind "one Edit screen, one Save" for a saved quotation or sales order. It keeps
 * what was last saved (header snapshot, each saved line's values, the line ids on the server and the
 * latest stamp), works out the steps with `planDocEdit`, runs them with `runDocEdit` and, when a step
 * fails, reloads the document and moves the saved steps into the baseline — the user's unsaved edits stay
 * in the grid, so pressing Save again sends only what is still unsaved.
 */
/** Under a field of a saved document that the update request does not take. */
export const FIXED_NOTE = 'Can’t be changed after saving';

export interface EditableDoc {
  id: string;
  concurrencyStamp: string;
  lines: { id: string }[];
}

export interface DocEditFailure {
  label: string;
  error: unknown;
  done: number;
  total: number;
}

export function useDocEdit<D extends EditableDoc>(o: {
  doc: D;
  /** GET path of the document (for the next stamp and the reload after a failure). */
  path: string;
  lines: PricedLine[];
  setLines: Dispatch<SetStateAction<PricedLine[]>>;
  /** The header (and proposal) as it is now, serialised; compared with what was last saved. */
  headerSnap: string;
  /** The saved line id a row still edits; undefined makes it a new line (and its saved line is removed). */
  idOf?: (l: PricedLine) => string | undefined;
  /** Saved lines this screen does not edit but keeps (they are not removed). */
  keptIds?: readonly string[];
  /** A saved row needs saving for a reason outside the row itself (e.g. the document currency changed). */
  forceChanged?: (l: PricedLine) => boolean;
  build: {
    /** `doc` is the document as last loaded (after a failed save, the reloaded one). */
    header: (stamp: string, doc: D) => EditRequest;
    remove: (id: string, stamp: string) => EditRequest;
    update: (l: PricedLine, existing: D['lines'][number], stamp: string) => EditRequest;
    add: (l: PricedLine, stamp: string) => EditRequest;
  };
  label: (l: PricedLine, n: number) => string;
  removedLabel: (existing: D['lines'][number] | undefined) => string;
  onSaved: (changed: boolean) => void;
}) {
  const qc = useQueryClient();
  const [doc, setDoc] = useState<D>(o.doc);
  const [savedIds, setSavedIds] = useState<string[]>(() => o.doc.lines.map((l) => l.id));
  const [headerBase, setHeaderBase] = useState(o.headerSnap);
  const [snaps, setSnaps] = useState<Record<string, string>>(() =>
    Object.fromEntries(o.lines.filter((l) => l.savedId).map((l) => [l.savedId!, lineEdits(l)])),
  );
  const [progress, setProgress] = useState<{ n: number; total: number } | null>(null);
  const [failure, setFailure] = useState<DocEditFailure>();
  /** Set before leaving after a save, so the leave guard lets the screen go. */
  const saved = useRef(false);
  const running = useRef(false);

  const idOf = (l: PricedLine) => (o.idOf ? o.idOf(l) : l.savedId);
  const changed = (l: PricedLine) =>
    !!l.savedId && (lineEdits(l) !== snaps[l.savedId] || !!o.forceChanged?.(l));
  const headerChanged = o.headerSnap !== headerBase;

  const plan = (): EditStep[] =>
    planDocEdit<PricedLine>({
      headerChanged,
      header: (s) => o.build.header(s, doc),
      savedIds: savedIds.filter((id) => !o.keptIds?.includes(id)),
      lines: o.lines,
      idOf,
      keyOf: (l) => l.key,
      changed,
      label: o.label,
      removedLabel: (id) => o.removedLabel(doc.lines.find((x) => x.id === id)),
      remove: o.build.remove,
      update: (l, id, s) =>
        o.build.update(
          l,
          doc.lines.find((x) => x.id === id)!,
          s,
        ),
      add: o.build.add,
    });

  const send = (r: EditRequest) =>
    r.method === 'post'
      ? api.post<unknown>(r.path, r.body)
      : r.method === 'put'
        ? api.put<unknown>(r.path, r.body)
        : api.delete<unknown>(r.path);

  const save = async () => {
    if (running.current) return;
    const steps = plan();
    if (!steps.length) {
      saved.current = true;
      o.onSaved(false);
      return;
    }
    running.current = true;
    setFailure(undefined);
    const header = o.headerSnap;
    const rows = new Map(o.lines.map((l) => [l.key, l]));
    const done: { step: EditStep; response: unknown }[] = [];
    let current: EditStep | undefined;
    const result = await runDocEdit(steps, {
      stamp: doc.concurrencyStamp,
      send: async (r) => {
        const response = await send(r);
        done.push({ step: current!, response });
        return response;
      },
      refetch: () => api.get<D>(o.path),
      onStep: (n, total, step) => {
        current = step;
        setProgress({ n, total });
      },
    });
    void qc.invalidateQueries({ queryKey: comKey });
    if (result.ok) {
      running.current = false;
      setProgress(null);
      saved.current = true;
      o.onSaved(true);
      return;
    }
    // Move what did save into the baseline; reload the document for its lines and latest stamp.
    const fresh = await api.get<D>(o.path).catch(() => undefined);
    let ids = savedIds;
    const nextSnaps = { ...snaps };
    const marked = new Map<number, PricedLine>();
    for (const { step, response } of done) {
      if (step.kind === 'header') setHeaderBase(header);
      if (step.kind === 'remove') ids = ids.filter((x) => x !== step.lineId);
      if ((step.kind === 'update' || step.kind === 'add') && step.lineKey !== undefined) {
        const row = rows.get(step.lineKey);
        const newId =
          step.kind === 'add' ? (response as { id?: unknown } | null)?.id : (step.lineId ?? undefined);
        if (row && typeof newId === 'string') {
          const m = markSaved(row, newId);
          marked.set(row.key, m);
          nextSnaps[newId] = lineEdits(m);
          if (step.kind === 'add') ids = [...ids, newId];
        }
      }
    }
    if (marked.size) setLines((ls) => ls.map((l) => marked.get(l.key) ?? l));
    if (fresh) {
      setDoc(fresh);
      ids = fresh.lines.map((l) => l.id);
    }
    setSavedIds(ids);
    setSnaps(nextSnaps);
    setFailure({ label: result.failed.label, error: result.error, done: result.done, total: steps.length });
    setProgress(null);
    running.current = false;
  };
  const setLines = o.setLines;

  return {
    doc,
    save: () => void save(),
    busy: progress !== null,
    busyLabel: progress ? progressLabel(progress.n, progress.total) : undefined,
    failure,
    saved,
    /** Pending changes compared with what is saved now. */
    pending: () => plan().length,
  };
}

/** Where one Save stopped: which change, why (the server's words) and what was already saved. */
export function DocEditFailureNote({ f }: { f: DocEditFailure }) {
  return (
    <StatusMessage
      kind="error"
      title={`Could not save “${f.label}”: ${userMessageFor(f.error)}`}
      description={
        f.done
          ? `${f.done} of ${f.total} changes were saved and are shown here. Fix this one and press Save again — only the unsaved changes are sent.`
          : 'Nothing was saved. Fix this and press Save again.'
      }
    />
  );
}

/**
 * Asks before leaving the edit screen with unsaved changes (menu, breadcrumb, Back or closing the tab).
 * Cancel and Esc in the footer already ask through FormFooter.
 */
export function LeaveGuard({ when }: { when: () => boolean }) {
  const b = useBlocker({ shouldBlockFn: () => when(), enableBeforeUnload: () => when(), withResolver: true });
  return (
    <ConfirmDialog
      open={b.status === 'blocked'}
      title="Discard changes?"
      message="Your changes on this form have not been saved and will be lost."
      confirmLabel="Discard changes"
      cancelLabel="Keep editing"
      onClose={() => b.reset?.()}
      onConfirm={() => b.proceed?.()}
    />
  );
}
