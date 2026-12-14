import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { ComboboxField, type ComboOption } from '@/shared/ui/Combobox';
import { Dialog } from '@/shared/ui/Dialog';
import { fullRow } from '@/shared/ui/DocumentForm';
import { MasterForm } from '@/features/master-data/master-ui';
import { MAX_PAGE_SIZE, type MasterRow } from '@/features/master-data/master-api';
import { masterResource } from '@/features/master-data/registry';

/** CustomerSummaryDto fields the picker shows (GET /api/v1/master/customers). */
interface CustomerRow {
  id: string;
  code: string;
  name: string;
  city?: string | null;
  countryCode?: string | null;
  status?: string;
  paymentTermsDays?: number | null;
}

/** One detail line under the name: place and credit terms, from the list row. */
export const customerDetail = (c: CustomerRow) =>
  [
    [c.city, c.countryCode].filter(Boolean).join(', '),
    c.paymentTermsDays != null ? `${c.paymentTermsDays} days credit` : '',
  ]
    .filter(Boolean)
    .join(' · ');

/**
 * Customer type-ahead for entry screens (UX-008-B): code · name with one detail line, and
 * "+ Create new customer" at the end of the list when the user may create customers. That opens the
 * existing customer form (POST /api/v1/master/customers, CreateCustomerRequest) in a dialog and selects
 * the new customer once it is saved.
 */
export function CustomerPick({
  value,
  onChange,
  label = 'Customer',
  required,
  hint,
  name = 'customerId',
  error,
  className = fullRow,
}: {
  value: string;
  onChange: (id: string) => void;
  label?: string;
  required?: boolean;
  hint?: string;
  /** Field name for validation (error summary links, blur checks). */
  name?: string;
  error?: string;
  /** Grid placement; the primary choice takes the full row by default. */
  className?: string;
}) {
  const { principal } = useSession();
  const r = masterResource('customers')!;
  const canView = hasPermission(principal, r.view);
  const canCreate = hasPermission(principal, r.manage) && !!r.create;
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CustomerRow>();
  const q = useQuery({
    queryKey: ['master', 'customer-pick'],
    enabled: canView,
    staleTime: 60_000,
    retry: false,
    queryFn: ({ signal }) =>
      api.get<{ items?: CustomerRow[] }>(`${r.path}?page=1&pageSize=${MAX_PAGE_SIZE}`, { signal }),
  });
  const rows = q.data?.items ?? [];
  const all = created && !rows.some((x) => x.id === created.id) ? [...rows, created] : rows;
  const options: ComboOption[] = all
    .filter((c) => c.status !== 'Inactive' || c.id === value)
    .map((c) => ({
      value: c.id,
      label: [c.code, c.name].filter(Boolean).join(' · '),
      hint: customerDetail(c) || undefined,
    }));
  return (
    <>
      <ComboboxField
        label={label}
        name={name}
        error={error}
        className={className}
        required={required}
        hint={!canView || q.isError ? 'List unavailable for your account.' : hint}
        placeholder={q.isPending && canView ? 'Loading…' : 'Type a name or code…'}
        options={options}
        value={value}
        onChange={onChange}
        action={canCreate ? { label: '+ Create new customer', onSelect: () => setCreating(true) } : undefined}
      />
      {/* Portalled out of the document's <form>; its submit must not reach the document form. */}
      {createPortal(
        <div onSubmit={(e) => e.stopPropagation()}>
          <Dialog
            open={creating}
            onClose={() => setCreating(false)}
            title="New customer"
            description="Saved to your customer list and chosen on this document."
            size="lg"
          >
            {creating && r.create ? (
              <MasterForm
                r={r}
                schema={r.create}
                onDone={() => setCreating(false)}
                onCreated={(row: MasterRow | undefined) => {
                  if (!row?.id) return;
                  setCreated(row as unknown as CustomerRow);
                  onChange(String(row.id));
                }}
              />
            ) : null}
          </Dialog>
        </div>,
        document.body,
      )}
    </>
  );
}
