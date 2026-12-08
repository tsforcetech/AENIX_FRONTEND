/**
 * The backend has no list endpoints for GRNs, release orders, dispatches, PODs, returns,
 * transfers, counts or adjustments (API-ISS-013). Until it does, each user's browser keeps a short
 * list of the documents they opened or created, so they can find them again. Only record ids,
 * numbers and kinds are kept — never tokens or business data — and losing the list is harmless.
 */
export type DocKind =
  | 'grns'
  | 'release-orders'
  | 'dispatches'
  | 'pods'
  | 'returns'
  | 'transfers'
  | 'stock-counts'
  | 'stock-adjustments';

export const DOC_LABEL: Record<DocKind, string> = {
  grns: 'Goods receipt (GRN)',
  'release-orders': 'Release order',
  dispatches: 'Dispatch',
  pods: 'Proof of delivery',
  returns: 'Return',
  transfers: 'Transfer',
  'stock-counts': 'Stock count',
  'stock-adjustments': 'Stock adjustment',
};

export interface RecentDoc {
  kind: DocKind;
  id: string;
  number: string;
  at: string;
}

const KEY = 'aenix.warehouse.recent';
const MAX = 40;

export function readRecent(): RecentDoc[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list)
      ? list.filter(
          (d): d is RecentDoc =>
            !!d &&
            typeof d === 'object' &&
            typeof (d as RecentDoc).id === 'string' &&
            (d as RecentDoc).kind in DOC_LABEL,
        )
      : [];
  } catch {
    return [];
  }
}

export function rememberDoc(kind: DocKind, id: string, number: unknown) {
  try {
    const next = [
      {
        kind,
        id,
        number: typeof number === 'string' && number ? number : id.slice(0, 8),
        at: new Date().toISOString(),
      },
      ...readRecent().filter((d) => !(d.kind === kind && d.id === id)),
    ].slice(0, MAX);
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage blocked: the list simply stays empty.
  }
}
