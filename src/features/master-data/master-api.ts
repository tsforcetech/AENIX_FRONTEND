import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import { LOOKUP_ONLY, masterResource, type MasterResource } from './registry';

/** PagedResult<T> as returned by MasterRepository list methods (branches, warehouses, customers, vendors, services). */
export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
}

export type MasterRow = Record<string, unknown> & { id?: string; concurrencyStamp?: string };

/** Server page size cap (MasterEndpoints.cs: pageSize > 100 → 100). */
export const MAX_PAGE_SIZE = 100;
export const PAGE_SIZE = 25;

export type StatusFilter = 'active' | 'inactive' | 'all';

export const masterKeys = {
  all: (key: string) => ['master', key] as const,
  list: (key: string, q: { search: string; status: StatusFilter; page: number }) =>
    ['master', key, 'list', q] as const,
  lookup: (key: string) => ['master', key, 'lookup'] as const,
};

export function isActiveRow(r: MasterResource, row: MasterRow): boolean {
  if (r.activeField === 'isActive') return row.isActive !== false;
  if (r.activeField === 'status') return String(row.status ?? 'Active').toLowerCase() === 'active';
  return true;
}

/** Query string for paged masters; the server filters by search/status and pages. */
export function listPath(
  r: MasterResource,
  q: { search: string; status: StatusFilter; page: number },
): string {
  if (!r.paged) return r.path;
  const p = new URLSearchParams();
  if (q.search.trim()) p.set('search', q.search.trim());
  if (q.status !== 'all') p.set('status', q.status === 'active' ? 'Active' : 'Inactive');
  p.set('page', String(q.page));
  p.set('pageSize', String(PAGE_SIZE));
  return `${r.path}?${p.toString()}`;
}

/** Plain-array masters: the server returns the full list; search/status are applied for display only. */
export function filterRows(
  r: MasterResource,
  rows: MasterRow[],
  q: { search: string; status: StatusFilter },
): MasterRow[] {
  const s = q.search.trim().toLowerCase();
  return rows.filter((row) => {
    if (q.status !== 'all' && isActiveRow(r, row) !== (q.status === 'active')) return false;
    if (!s) return true;
    return [r.codeField, r.nameField].some((f) =>
      String(row[f] ?? '')
        .toLowerCase()
        .includes(s),
    );
  });
}

export function useMasterList(r: MasterResource, q: { search: string; status: StatusFilter; page: number }) {
  return useQuery({
    queryKey: r.paged
      ? masterKeys.list(r.key, q)
      : masterKeys.list(r.key, { search: '', status: 'all', page: 1 }),
    queryFn: async ({ signal }) => {
      if (r.paged) {
        const res = await api.get<PagedResult<MasterRow>>(listPath(r, q), { signal });
        return { rows: res.items ?? [], total: res.totalCount ?? 0 };
      }
      const rows = await api.get<MasterRow[]>(r.path, { signal });
      return { rows: rows ?? [], total: rows?.length ?? 0 };
    },
    placeholderData: (prev) => prev,
  });
}

export interface LookupOption {
  value: string;
  label: string;
  inactive: boolean;
}

/** Options for a lookup field. 403 or failure → undefined so the form falls back to a text input. */
export function useLookup(resourceKey: string | undefined, valueField: string, enabled: boolean) {
  const r = resourceKey ? (masterResource(resourceKey) ?? LOOKUP_ONLY[resourceKey]) : undefined;
  return useQuery({
    queryKey: [...masterKeys.lookup(resourceKey ?? '-'), valueField],
    enabled: enabled && !!r,
    staleTime: 60_000,
    retry: false,
    queryFn: async ({
      signal,
    }): Promise<{ options: LookupOption[]; truncated: boolean; rows: MasterRow[] }> => {
      const def = r!;
      const full0 = masterResource(resourceKey!);
      const raw = def.paged
        ? await api.get<PagedResult<MasterRow>>(`${def.path}?page=1&pageSize=${MAX_PAGE_SIZE}`, { signal })
        : await api.get<MasterRow[]>(def.path, { signal });
      const listed = Array.isArray(raw) ? raw : (raw.items ?? []);
      const unwrap = !full0 && resourceKey ? LOOKUP_ONLY[resourceKey]?.unwrap : undefined;
      const rows = unwrap ? listed.map((x) => (x[unwrap] ?? {}) as MasterRow) : listed;
      const truncated = !Array.isArray(raw) && raw.totalCount > rows.length;
      const full = masterResource(resourceKey!);
      return {
        truncated,
        rows,
        options: rows
          .filter((row) => row[valueField] != null)
          .map((row) => ({
            value: String(row[valueField]),
            label: [row[def.codeField], row[def.nameField]].filter((x) => x != null && x !== '').join(' · '),
            inactive: full ? !isActiveRow(full, row) : false,
          })),
      };
    },
  });
}

export function useCreateMaster(r: MasterResource) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post<MasterRow>(r.path, body),
    onSettled: () => qc.invalidateQueries({ queryKey: ['master'] }),
  });
}

export function useUpdateMaster(r: MasterResource) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; body: Record<string, unknown> }) =>
      api.put<MasterRow>(`${r.path}/${encodeURIComponent(v.id)}`, v.body),
    onSettled: () => qc.invalidateQueries({ queryKey: ['master'] }),
  });
}

export function useMasterLifecycle(r: MasterResource, action: 'activate' | 'deactivate') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; concurrencyStamp: string; reason: string | null }) =>
      api.post<{ id: string; status: string }>(`${r.path}/${encodeURIComponent(v.id)}/${action}`, {
        concurrencyStamp: v.concurrencyStamp,
        reason: v.reason,
      }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['master'] }),
  });
}
