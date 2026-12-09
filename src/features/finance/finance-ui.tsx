import type { ReactNode } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Card } from '@/shared/ui/Card';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useLookup } from '@/features/master-data/master-api';
import { aed } from './finance-api';

/** id → "CODE · Name" from a master lookup (falls back to the id when the lookup is not visible). */
export function useNames(resource: string, enabled = true) {
  const q = useLookup(resource, 'id', enabled);
  const map = new Map((q.data?.options ?? []).map((o) => [o.value, o.label]));
  return (id: unknown) => (id == null || id === '' ? '—' : (map.get(String(id)) ?? String(id)));
}

/** Right-aligned AED figure; negatives in red. */
export function Amt({ v }: { v: unknown }) {
  const n = Number(v ?? 0);
  return <span className={n < 0 ? 'text-danger' : undefined}>{aed(v)}</span>;
}

export const right = 'right' as const;

/** A titled block of headline figures with a reconciled / balanced badge. */
export function Totals({
  title,
  ok,
  okLabel = 'Reconciled',
  badLabel = 'Difference found',
  items,
}: {
  title: string;
  ok?: boolean;
  okLabel?: string;
  badLabel?: string;
  items: { label: string; value: ReactNode }[];
}) {
  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-title-s font-semibold">{title}</h2>
        {ok === undefined ? null : <Badge tone={ok ? 'success' : 'danger'}>{ok ? okLabel : badLabel}</Badge>}
      </div>
      <DescriptionList columns={3} items={items} />
    </Card>
  );
}

/** Shown until the user has filled the inputs a report needs. */
export function NeedInput({ text }: { text: string }) {
  return <StatusMessage kind="empty" title={text} />;
}

export const firstOfYear = () => `${new Date().getUTCFullYear()}-01-01`;
