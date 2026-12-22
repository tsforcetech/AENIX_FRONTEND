import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { useLookup } from '@/features/master-data/master-api';
import { LOOKUP_ONLY, masterResource } from '@/features/master-data/registry';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { ComboboxField } from '@/shared/ui/Combobox';
import { FieldShell, inputClasses, SelectField, TextField } from '@/shared/ui/Field';
import { humanize, type FilterSpec, type FilterValues } from './report-logic';

type Opt = { value: string; label: string };

/**
 * Pickers that are not generic masters: read from the owning module's list (first page only,
 * permission-gated). Shapes: Paged {items} for contracts/projects/jobs, arrays for years/products.
 */
const OTHER: Record<
  string,
  { perm: string; path: (v: FilterValues) => string | null; label: (r: Record<string, unknown>) => string }
> = {
  contracts: {
    perm: 'commercial.contract.view',
    path: () => '/api/v1/commercial/contracts?page=1&pageSize=100',
    label: (r) => [r.contractNumber, r.customerName].filter(Boolean).join(' · '),
  },
  projects: {
    perm: 'commercial.project.view',
    path: () => '/api/v1/commercial/projects?page=1&pageSize=100',
    label: (r) => [r.projectCode, r.projectName].filter(Boolean).join(' · '),
  },
  jobs: {
    perm: 'operations.job.view',
    path: () => '/api/v1/operations/jobs?page=1&pageSize=100',
    label: (r) => [r.jobNumber, r.customerName].filter(Boolean).join(' · '),
  },
  'financial-years': {
    perm: 'finance.invoice.view',
    path: () => '/api/v1/accounts/financial-years',
    label: (r) => [r.yearCode, r.name].filter(Boolean).join(' · '),
  },
  products: {
    perm: 'operations.warehouse.view',
    path: (v) =>
      v.CustomerId
        ? `/api/v1/operations/warehouse/masters/products?customerId=${encodeURIComponent(v.CustomerId)}`
        : null,
    label: (r) => [r.customerSku, r.description].filter(Boolean).join(' · '),
  },
};

function useOptions(spec: FilterSpec, values: FilterValues) {
  const { principal } = useSession();
  const key = spec.lookup ?? '';
  const master = masterResource(key) ?? LOOKUP_ONLY[key];
  const masterAllowed = !!master && hasPermission(principal, master.view);
  const valueField = key === 'currencies' ? 'isoCode' : 'id';
  const m = useLookup(master ? key : undefined, valueField, masterAllowed);
  const other = OTHER[key];
  const otherPath = other ? other.path(values) : null;
  const otherAllowed = !!other && hasPermission(principal, other.perm);
  const o = useQuery({
    queryKey: ['reporting', 'lookup', key, otherPath],
    enabled: otherAllowed && !!otherPath,
    staleTime: 60_000,
    retry: false,
    queryFn: async ({ signal }): Promise<Opt[]> => {
      const raw = await api.get<unknown>(otherPath!, { signal });
      const rows = (Array.isArray(raw) ? raw : ((raw as { items?: unknown[] })?.items ?? [])) as Record<
        string,
        unknown
      >[];
      return rows
        .filter((r) => typeof r.id === 'string')
        .map((r) => ({ value: r.id as string, label: other!.label(r) || String(r.id) }));
    },
  });
  if (master)
    return {
      allowed: masterAllowed,
      options: m.data?.options.filter((x) => !x.inactive).map((x) => ({ value: x.value, label: x.label })),
      failed: m.isError,
      waitingFor: undefined as string | undefined,
    };
  return {
    allowed: otherAllowed,
    options: o.data,
    failed: o.isError,
    waitingFor: other && !otherPath ? 'Choose a customer first.' : undefined,
  };
}

function LookupFilter({
  spec,
  values,
  onChange,
}: {
  spec: FilterSpec;
  values: FilterValues;
  onChange: (v: string) => void;
}) {
  const { allowed, options, failed, waitingFor } = useOptions(spec, values);
  const value = values[spec.name] ?? '';
  const hint = !allowed
    ? `You cannot open the ${spec.label.toLowerCase()} list, so this filter is not available.`
    : failed
      ? `The ${spec.label.toLowerCase()} list could not be loaded.`
      : waitingFor;
  const opts: Opt[] = [{ value: '', label: `All` }, ...(options ?? [])];
  if (value && !opts.some((x) => x.value === value))
    opts.push({ value, label: 'Saved choice (not in list)' });
  return (
    <ComboboxField
      label={spec.label}
      hint={hint}
      options={opts}
      value={value}
      onChange={onChange}
      disabled={!allowed || !!waitingFor || (!options && !value)}
      placeholder={options ? 'Type to search…' : 'Loading…'}
    />
  );
}

/** One field per filter the report declares; ids are always picked from a list, never typed. */
export function FilterFields({
  fields,
  values,
  onChange,
  statusSuggestions,
}: {
  fields: FilterSpec[];
  values: FilterValues;
  onChange: (name: string, v: string) => void;
  /** Status values seen in the last result, offered as suggestions. */
  statusSuggestions?: string[];
}) {
  const listId = useId();
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {fields.map((f) =>
        f.kind === 'date' ? (
          <TextField
            key={f.name}
            type="date"
            label={f.label}
            value={values[f.name] ?? ''}
            onChange={(e) => onChange(f.name, e.target.value)}
          />
        ) : f.kind === 'choice' ? (
          <SelectField
            key={f.name}
            label={f.label}
            value={values[f.name] ?? ''}
            onChange={(e) => onChange(f.name, e.target.value)}
            options={[
              { value: '', label: f.required ? 'Choose…' : 'Any' },
              ...(f.options ?? []).map((o) => ({ value: o, label: humanize(o) })),
            ]}
          />
        ) : f.kind === 'lookup' ? (
          <LookupFilter key={f.name} spec={f} values={values} onChange={(v) => onChange(f.name, v)} />
        ) : (
          <FieldShell key={f.name} label={f.label} hint={f.hint}>
            {({ id, describedBy }) => (
              <>
                <input
                  id={id}
                  aria-describedby={describedBy}
                  className={`${inputClasses} h-10`}
                  value={values[f.name] ?? ''}
                  maxLength={100}
                  list={f.name === 'Status' && statusSuggestions?.length ? listId : undefined}
                  onChange={(e) => onChange(f.name, e.target.value)}
                />
                {f.name === 'Status' && statusSuggestions?.length ? (
                  <datalist id={listId}>
                    {statusSuggestions.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                ) : null}
              </>
            )}
          </FieldShell>
        ),
      )}
    </div>
  );
}
