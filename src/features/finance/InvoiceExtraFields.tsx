import { useMemo } from 'react';
import { ComboboxField } from '@/shared/ui/Combobox';
import { TextField } from '@/shared/ui/Field';
import { useLookup } from '@/features/master-data/master-api';
import { FIN, useFinCan, useFinGet } from './finance-api';
import { remittanceOptions, type CompanyBankAccount, type InvoiceExtras } from './invoice-extras';

/**
 * INVOICE-001 header fields (BE-155 service period, BE-156 customer contact, BE-157 issuing branch / TRN,
 * BE-158 remittance bank, BE-164 customer project). Each picker shows only when the user may read its list:
 * customers (master.customer.view), projects (commercial.project.view), branches (master.branch.view),
 * company bank accounts (finance.funding_account.select — masked numbers only).
 */
interface Contact {
  id: string;
  fullName: string;
  jobTitle?: string | null;
  designation?: string | null;
  isPrimary?: boolean;
  status?: string;
}
interface Project {
  id: string;
  projectCode: string;
  projectName: string;
  status?: string;
}

export function useRemittanceBanks(enabled = true) {
  const can = useFinCan();
  const allowed = enabled && can('finance.funding_account.select');
  const q = useFinGet<CompanyBankAccount[]>(`${FIN}/company-bank-accounts?activeOnly=true`, allowed);
  return { allowed, rows: Array.isArray(q.data) ? q.data : undefined };
}

export function InvoiceExtraFields({
  customerId,
  currency,
  value,
  onChange,
  error,
  project = true,
}: {
  customerId: string;
  currency: string;
  value: InvoiceExtras;
  onChange: (v: InvoiceExtras) => void;
  error: (field: string) => string | undefined;
  /** Customer project is not on PrepareSalesInvoiceFromBillingRequest. */
  project?: boolean;
}) {
  const can = useFinCan();
  const set = (k: keyof InvoiceExtras) => (v: string) => onChange({ ...value, [k]: v });
  const canContacts = can('master.customer.view') && !!customerId;
  const canProjects = project && can('commercial.project.view') && !!customerId;
  const canBranches = can('master.branch.view');
  const customer = useFinGet<{ contacts?: Contact[] }>(
    `/api/v1/master/customers/${encodeURIComponent(customerId)}`,
    canContacts,
  );
  const projects = useFinGet<{ items?: Project[] }>(
    `/api/v1/commercial/projects?customerId=${encodeURIComponent(customerId)}&page=1&pageSize=100`,
    canProjects,
  );
  const branches = useLookup('branches', 'id', canBranches);
  const banks = useRemittanceBanks();
  const contactOpts = useMemo(
    () =>
      (customer.data?.contacts ?? [])
        .filter((c) => !c.status || c.status === 'Active' || c.id === value.customerContactId)
        .map((c) => ({
          value: c.id,
          label: [c.fullName, c.jobTitle ?? c.designation, c.isPrimary ? 'primary' : '']
            .filter(Boolean)
            .join(' · '),
        })),
    [customer.data, value.customerContactId],
  );
  const projectOpts = useMemo(
    () =>
      (projects.data?.items ?? []).map((p) => ({
        value: p.id,
        label: `${p.projectCode} · ${p.projectName}`,
      })),
    [projects.data],
  );
  const branchOpts = (branches.data?.options ?? [])
    .filter((o) => !o.inactive || o.value === value.branchId)
    .map((o) => ({ value: o.value, label: o.label }));
  const bankOpts = remittanceOptions(banks.rows, currency, value.branchId);
  const none = (label: string) => [{ value: '', label }];
  return (
    <>
      <TextField
        label="Service period from"
        name="servicePeriodFrom"
        type="date"
        value={value.servicePeriodFrom}
        error={error('servicePeriodFrom')}
        onChange={(e) => set('servicePeriodFrom')(e.target.value)}
        hint="The period the services were delivered. Printed on the invoice."
      />
      <TextField
        label="Service period to"
        name="servicePeriodTo"
        type="date"
        value={value.servicePeriodTo}
        error={error('servicePeriodTo')}
        onChange={(e) => set('servicePeriodTo')(e.target.value)}
      />
      {canContacts ? (
        <ComboboxField
          label="Customer contact"
          name="customerContactId"
          options={[...none('No contact'), ...contactOpts]}
          value={value.customerContactId}
          onChange={set('customerContactId')}
          hint="Printed as “Attn:” on the invoice."
        />
      ) : null}
      {canProjects ? (
        <ComboboxField
          label="Customer project"
          name="customerProjectId"
          options={[...none('No project'), ...projectOpts]}
          value={value.customerProjectId}
          onChange={set('customerProjectId')}
        />
      ) : null}
      {canBranches ? (
        <ComboboxField
          label="Issuing branch"
          name="branchId"
          options={[...none('Company head office'), ...branchOpts]}
          value={value.branchId}
          onChange={(v) => {
            // A bank tied to another branch is no longer valid for this invoice.
            const ok = remittanceOptions(banks.rows, currency, v).some(
              (o) => o.value === value.remittanceBankAccountId,
            );
            onChange({
              ...value,
              branchId: v,
              remittanceBankAccountId: ok ? value.remittanceBankAccountId : '',
            });
          }}
          hint="The branch address and its TRN are printed on the invoice."
        />
      ) : null}
      {banks.allowed ? (
        <ComboboxField
          label="Pay to bank account"
          name="remittanceBankAccountId"
          options={[...none('Default remittance account'), ...bankOpts]}
          value={value.remittanceBankAccountId}
          onChange={set('remittanceBankAccountId')}
          hint={
            bankOpts.length
              ? 'Approved accounts in the invoice currency. Full bank details are printed only on the invoice.'
              : 'No approved remittance account in this currency — the default is used, if any.'
          }
        />
      ) : null}
    </>
  );
}
