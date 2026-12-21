import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '@/shared/api/http';
import { Badge } from '@/shared/ui/Badge';
import { Card } from '@/shared/ui/Card';
import { ComboboxField } from '@/shared/ui/Combobox';
import { DataTable } from '@/shared/ui/DataTable';
import { TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { RowActions } from '@/shared/ui/RowActions';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { useLookup } from '@/features/master-data/master-api';
import { ErrorNote } from '@/features/master-data/master-ui';
import { d } from '@/features/ops-shared/ops-ui';
import { FIN, useFinCan, useFinGet, useFinWrite } from './finance-api';
import { Denied, FormDialog, crumbs, formGrid } from './accounts-d-ui';
import type { CompanyBankAccount } from './invoice-extras';

/**
 * Remittance bank details for invoices (BE-158). The list is the masked selector projection
 * (finance.funding_account.select); the full account number / IBAN / SWIFT are read only when an
 * administrator opens the editor (GET …/{id}/remittance, finance.funding_account.manage, security-audited)
 * and are kept only while the dialog is open (never cached in shared state).
 */
const MANAGE = 'finance.funding_account.manage';
const SELECT = 'finance.funding_account.select';

interface Remittance extends CompanyBankAccount {
  remittanceAccountNumber?: string | null;
  iban?: string | null;
  swiftBic?: string | null;
  bankNameOverride?: string | null;
}

export function RemittanceAccountsPage() {
  const can = useFinCan();
  const allowed = can(MANAGE) && can(SELECT);
  const q = useFinGet<CompanyBankAccount[]>(`${FIN}/company-bank-accounts?activeOnly=false`, allowed);
  const branches = useLookup('branches', 'id', allowed && can('master.branch.view'));
  const [editing, setEditing] = useState<CompanyBankAccount>();
  if (!allowed) return <Denied title="Remittance accounts" what="remittance bank details" />;
  const branchName = (id: unknown) =>
    id ? (branches.data?.options.find((o) => o.value === id)?.label ?? 'A branch') : 'All branches';
  const rows = (Array.isArray(q.data) ? q.data : []).filter((a) => a.accountType?.toLowerCase() === 'bank');
  return (
    <div className="space-y-5">
      <PageHeader
        title="Remittance accounts"
        crumbs={crumbs}
        description="Bank accounts customers pay into. Only approved accounts are printed on invoices, in the invoice currency and for the issuing branch."
      />
      <Card>
        <DataTable
          caption="Remittance accounts"
          rows={q.isPending ? undefined : rows}
          loading={q.isPending}
          error={q.error}
          rowKey={(a) => a.id}
          emptyTitle="No bank accounts"
          emptyDescription="Add a company bank account first."
          columns={[
            { key: 'n', header: 'Account', cell: (a) => `${a.accountCode} · ${a.accountName}` },
            { key: 'm', header: 'Number', cell: (a) => d(a.maskedAccountNumber) },
            { key: 'c', header: 'Currency', cell: (a) => a.currencyCode },
            { key: 'b', header: 'Branch', cell: (a) => branchName(a.branchId), hideOnMobile: true },
            {
              key: 's',
              header: 'Remittance',
              cell: (a) => (
                <span className="flex flex-wrap gap-1">
                  <Badge tone={a.isRemittanceApproved ? 'success' : 'neutral'}>
                    {a.isRemittanceApproved ? 'Approved' : 'Not approved'}
                  </Badge>
                  {a.isDefaultRemittance ? <Badge tone="brand">Default</Badge> : null}
                  {a.isActive ? null : <Badge tone="neutral">Inactive</Badge>}
                </span>
              ),
            },
            {
              key: 'x',
              header: <span className="sr-only">Actions</span>,
              cell: (a) => (
                <RowActions
                  record={a.accountCode}
                  actions={[
                    {
                      kind: 'edit',
                      label: `Edit remittance details of ${a.accountCode}`,
                      onClick: () => setEditing(a),
                    },
                  ]}
                />
              ),
            },
          ]}
        />
      </Card>
      {editing ? <RemittanceEditor account={editing} onClose={() => setEditing(undefined)} /> : null}
    </div>
  );
}

function RemittanceEditor({ account, onClose }: { account: CompanyBankAccount; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const can = useFinCan();
  const w = useFinWrite();
  const key = ['remittance-private', account.id];
  const q = useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      api.get<Remittance>(`${FIN}/company-bank-accounts/${encodeURIComponent(account.id)}/remittance`, {
        signal,
      }),
    retry: false,
    gcTime: 0,
    staleTime: 0,
  });
  // Drop the unmasked details as soon as the editor closes.
  useEffect(() => () => qc.removeQueries({ queryKey: key }), [qc, account.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const branches = useLookup('branches', 'id', can('master.branch.view'));
  const [edited, setF] = useState<Record<string, string | boolean>>();
  // The form starts from the server's values and keeps what the user changes.
  const f: Record<string, string | boolean> | undefined =
    edited ??
    (q.data
      ? {
          branchId: q.data.branchId ?? '',
          isDefaultRemittance: !!q.data.isDefaultRemittance,
          remittanceAccountNumber: q.data.remittanceAccountNumber ?? '',
          iban: q.data.iban ?? '',
          swiftBic: q.data.swiftBic ?? '',
          bankNameOverride: q.data.bankNameOverride ?? '',
          isRemittanceApproved: !!q.data.isRemittanceApproved,
        }
      : undefined);
  const s = (k: string) => (typeof f?.[k] === 'string' ? (f[k] as string) : '');
  const set = (k: string) => (v: string | boolean) => setF({ ...f, [k]: v });
  const blank = (v: string) => (v.trim() ? v.trim() : null);
  return (
    <FormDialog
      open
      onClose={onClose}
      title={`Remittance details — ${account.accountCode}`}
      description="These details are printed on invoices as the account to pay into. Viewing and saving them is recorded in the security audit."
      error={w.error}
      busy={w.isPending}
      submit="Save details"
      onSubmit={() => {
        if (!q.data || !f) return;
        w.mutate(
          {
            method: 'put',
            path: `${FIN}/company-bank-accounts/${encodeURIComponent(account.id)}/remittance`,
            body: {
              concurrencyStamp: q.data.concurrencyStamp,
              branchId: blank(s('branchId')),
              isDefaultRemittance: f.isDefaultRemittance === true,
              remittanceAccountNumber: blank(s('remittanceAccountNumber')),
              iban: blank(s('iban')),
              swiftBic: blank(s('swiftBic')),
              bankNameOverride: blank(s('bankNameOverride')),
              isRemittanceApproved: f.isRemittanceApproved === true,
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Remittance details saved' });
              onClose();
            },
          },
        );
      }}
    >
      {q.error ? (
        <ErrorNote error={q.error} />
      ) : !f ? (
        <StatusMessage kind="loading" title="Loading details…" />
      ) : (
        <div className={formGrid}>
          <TextField
            label="Account number"
            autoComplete="off"
            value={s('remittanceAccountNumber')}
            onChange={(e) => set('remittanceAccountNumber')(e.target.value)}
          />
          <TextField
            label="IBAN"
            autoComplete="off"
            value={s('iban')}
            onChange={(e) => set('iban')(e.target.value)}
            hint="An account number or an IBAN is needed to print it."
          />
          <TextField
            label="SWIFT / BIC"
            autoComplete="off"
            value={s('swiftBic')}
            onChange={(e) => set('swiftBic')(e.target.value)}
          />
          <TextField
            label="Bank name on invoices"
            value={s('bankNameOverride')}
            onChange={(e) => set('bankNameOverride')(e.target.value)}
            hint="Blank = the bank's own name"
          />
          {can('master.branch.view') ? (
            <ComboboxField
              label="Branch"
              options={[
                { value: '', label: 'All branches' },
                ...(branches.data?.options ?? []).map((o) => ({ value: o.value, label: o.label })),
              ]}
              value={s('branchId')}
              onChange={set('branchId')}
            />
          ) : null}
          <label className="flex items-center gap-2 self-end pb-2 text-body-s">
            <input
              type="checkbox"
              className="size-4"
              checked={f.isDefaultRemittance === true}
              onChange={(e) => set('isDefaultRemittance')(e.target.checked)}
            />
            Default for its currency and branch
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-body-s">
            <input
              type="checkbox"
              className="size-4"
              checked={f.isRemittanceApproved === true}
              onChange={(e) => set('isRemittanceApproved')(e.target.checked)}
            />
            Approved for printing on invoices
          </label>
        </div>
      )}
    </FormDialog>
  );
}
