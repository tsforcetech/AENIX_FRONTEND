/**
 * DOC-EDIT-1 — "one Edit screen, one Save" for quotations and sales orders.
 *
 * The contract has no whole-document update, so one Save is a short sequence of the published calls:
 *   1. PUT the header (skipped when nothing in it changed),
 *   2. DELETE the removed lines,
 *   3. PUT the changed lines,
 *   4. POST the new lines,
 * one at a time, each carrying the document's latest concurrency stamp. A header PUT and a line DELETE
 * answer with the whole document (its new stamp is chained straight on); a line POST/PUT answers with the
 * line only, so the document is read again (GET) for the next stamp. The run stops at the first failure
 * and reports which step failed; the screen then reloads the document so the steps that did save show.
 */

export type WriteMethod = 'post' | 'put' | 'delete';
export interface EditRequest {
  method: WriteMethod;
  path: string;
  body?: unknown;
}
export type StepKind = 'header' | 'remove' | 'update' | 'add';

export interface EditStep {
  kind: StepKind;
  /** Plain words for progress and errors, e.g. "Remove line 2 – Handling in". */
  label: string;
  /** The grid line this step saves (update/add), so the screen can point at it after a failure. */
  lineKey?: number;
  /** The saved line id (remove/update). */
  lineId?: string;
  request: (concurrencyStamp: string) => EditRequest;
}

export interface PlanInput<L> {
  /** Something in the header (or proposal) differs from the loaded document. */
  headerChanged: boolean;
  header: (stamp: string) => EditRequest;
  /** Ids of the loaded document's lines that this screen manages. */
  savedIds: readonly string[];
  /** The lines in the grid now, in order. */
  lines: readonly L[];
  /** Saved line id of a grid line (undefined for a new line). */
  idOf: (l: L) => string | undefined;
  /** Grid key of a line. */
  keyOf: (l: L) => number;
  /** A saved line whose editable values differ from what was loaded. */
  changed: (l: L) => boolean;
  /** Label of a line for progress and errors (`n` is its 1-based position in the grid). */
  label: (l: L, n: number) => string;
  /** Label of a removed saved line. */
  removedLabel: (id: string) => string;
  remove: (id: string, stamp: string) => EditRequest;
  update: (l: L, id: string, stamp: string) => EditRequest;
  add: (l: L, stamp: string) => EditRequest;
}

/** The steps one Save needs, in the order they run: header → removes → updates → adds. */
export function planDocEdit<L>(p: PlanInput<L>): EditStep[] {
  const steps: EditStep[] = [];
  if (p.headerChanged) steps.push({ kind: 'header', label: 'Details', request: p.header });
  const kept = new Set(p.lines.map(p.idOf).filter((x): x is string => !!x));
  for (const id of p.savedIds)
    if (!kept.has(id))
      steps.push({
        kind: 'remove',
        label: p.removedLabel(id),
        lineId: id,
        request: (s) => p.remove(id, s),
      });
  p.lines.forEach((l, i) => {
    const id = p.idOf(l);
    if (id && p.savedIds.includes(id) && p.changed(l))
      steps.push({
        kind: 'update',
        label: p.label(l, i + 1),
        lineKey: p.keyOf(l),
        lineId: id,
        request: (s) => p.update(l, id, s),
      });
  });
  p.lines.forEach((l, i) => {
    if (!p.idOf(l))
      steps.push({ kind: 'add', label: p.label(l, i + 1), lineKey: p.keyOf(l), request: (s) => p.add(l, s) });
  });
  return steps;
}

export type RunResult =
  | { ok: true; done: number; stamp: string }
  | { ok: false; done: number; failed: EditStep; index: number; error: unknown };

export interface RunOptions {
  /** The loaded document's stamp. */
  stamp: string;
  send: (r: EditRequest) => Promise<unknown>;
  /** GET the document (for the next stamp when a response carries none). */
  refetch: () => Promise<{ concurrencyStamp: string }>;
  /** Called before each step: `n` is 1-based. */
  onStep?: (n: number, total: number, step: EditStep) => void;
}

/** The document stamp in a response, when the response is the document (not a line). */
export const stampIn = (r: unknown): string | undefined => {
  if (!r || typeof r !== 'object') return undefined;
  const s = (r as { concurrencyStamp?: unknown }).concurrencyStamp;
  return typeof s === 'string' && s ? s : undefined;
};

/** Runs the steps one after another, chaining the stamp; stops at the first failure. */
export async function runDocEdit(steps: readonly EditStep[], o: RunOptions): Promise<RunResult> {
  let stamp = o.stamp;
  for (const [i, step] of steps.entries()) {
    o.onStep?.(i + 1, steps.length, step);
    let r: unknown;
    try {
      r = await o.send(step.request(stamp));
    } catch (error) {
      return { ok: false, done: i, failed: step, index: i, error };
    }
    const next = stampIn(r);
    // The last step needs no next stamp: the screen reloads the document afterwards anyway.
    if (next) stamp = next;
    else if (i < steps.length - 1) {
      try {
        stamp = (await o.refetch()).concurrencyStamp;
      } catch (error) {
        // This step saved; the next one cannot start without the document's new stamp.
        return { ok: false, done: i + 1, failed: steps[i + 1]!, index: i + 1, error };
      }
    }
  }
  return { ok: true, done: steps.length, stamp };
}

/** "Saving 3 of 5…" for the Save button. */
export const progressLabel = (n: number, total: number) =>
  total > 1 ? `Saving ${n} of ${total}…` : 'Saving…';
