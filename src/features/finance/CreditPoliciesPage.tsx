import { useState } from 'react';
import { Badge, type Tone } from '@/shared/ui/Badge';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { ListPage } from '@/shared/ui/ListPage';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { dt } from '@/features/ops-shared/ops-ui';
import { day, money } from '@/features/commercial/commercial-api';
import { FIN, useFinCan, useFinGet } from './finance-api';
import { useNames } from './finance-ui';
import { Denied, crumbs } from './accounts-d-ui';
import { qs } from './accounts-d-api';

/**
 * Customer credit policies (FE-INT-08, handoff v1.7 §6.1): read-only list from
 * GET /api/v1/accounts/ar/credit-policies?customerId=&status= (→ CustomerCreditPolicy[]), permission
 * finance.ar.view with customer scope (FinanceEndpoints.cs L954-962). Setting a policy stays with the
 * existing POST (finance.credit_control.manage) and is not offered here.
 */
export const CREDIT_POLICY_PATH = `${FIN}/ar/credit-policies`;
export const CREDIT_POLICY_VIEW = 'finance.ar.view';
/** CustomerCreditPolicies.Status as the service writes it (a new policy inactivates the previous one). */
export const CREDIT_POLICY_STATUSES = ['Active', 'Inactive'] as const;

export interface CreditPolicy {
  id: string;
  customerId: string;
  creditLimitAmount: number | string;
  currencyCode: string;
  overdueThresholdDays: number | string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: string;
  approvedByUserId: string | null;
  approvedAtUtc: string | null;
  createdAtUtc: string;
  [k: string]: unknown;
}

const tone = (s: string): Tone => (s === 'Active' ? 'success' : 'neutral');
const limit = (p: CreditPolicy) => money(p.creditLimitAmount, p.currencyCode);

function columns(customerName?: (id: string) => string): Column<CreditPolicy>[] {
  return [
    ...(customerName
      ? [
          {
            key: 'c',
            header: 'Customer',
            cell: (p: CreditPolicy) => <span className="font-medium">{customerName(p.customerId)}</span>,
          },
        ]
      : []),
    { key: 'l', header: 'Credit limit', align: 'right', cell: (p) => limit(p) },
    { key: 'o', header: 'Overdue after', cell: (p) => `${String(p.overdueThresholdDays)} days` },
    {
      key: 'e',
      header: 'Effective',
      cell: (p) => `${day(p.effectiveFrom)} → ${p.effectiveTo ? day(p.effectiveTo) : 'open-ended'}`,
    },
    {
      key: 'a',
      header: 'Approved',
      hideOnMobile: true,
      cell: (p) => (p.approvedAtUtc ? dt(p.approvedAtUtc) : 'Not approved'),
    },
    { key: 's', header: 'Status', cell: (p) => <Badge tone={tone(p.status)}>{p.status}</Badge> },
  ];
}

export function CreditPoliciesPage() {
  const can = useFinCan();
  const allowed = can(CREDIT_POLICY_VIEW);
  const [status, setStatus] = useState('');
  const [customerId, setCustomerId] = useState('');
  const customerName = useNames('customers', allowed);
  const q = useFinGet<CreditPolicy[]>(`${CREDIT_POLICY_PATH}?${qs({ customerId, status })}`, allowed);
  if (!allowed) return <Denied title="Credit policies" />;
  return (
    <ListPage
      title="Credit policies"
      crumbs={crumbs}
      description="Credit limit and overdue threshold agreed for each customer. You see the customers you have access to."
      views={[
        { value: '', label: 'All credit policies' },
        ...CREDIT_POLICY_STATUSES.map((s) => ({ value: s, label: `${s} credit policies` })),
      ]}
      view={status}
      onView={setStatus}
      exportName="credit-policies"
      filterCount={customerId ? 1 : 0}
      onClearFilters={() => setCustomerId('')}
      filters={
        <LookupPick
          label="Customer"
          spec={{ resource: 'customers', value: 'id' }}
          value={customerId}
          onChange={setCustomerId}
          allLabel="All customers"
        />
      }
    >
      <DataTable
        caption="Credit policies"
        rows={q.data}
        loading={q.isPending}
        error={q.error}
        rowKey={(p) => p.id}
        emptyTitle="No credit policies"
        emptyDescription="No credit policy is set for the customers and status you picked."
        columns={columns(customerName)}
      />
    </ListPage>
  );
}

/** Credit policies of one customer (customer detail). Hidden for users without receivables access. */
export function CustomerCreditPolicies({ customerId }: { customerId: string }) {
  const can = useFinCan();
  const allowed = can(CREDIT_POLICY_VIEW);
  const q = useFinGet<CreditPolicy[]>(`${CREDIT_POLICY_PATH}?${qs({ customerId })}`, allowed);
  if (!allowed) return null;
  return (
    <section className="space-y-2">
      <h3 className="text-body font-semibold">Credit policy</h3>
      <DataTable
        caption="Credit policies"
        rows={q.data}
        loading={q.isPending}
        error={q.error}
        rowKey={(p) => p.id}
        emptyTitle="No credit policy"
        emptyDescription="No credit limit has been set for this customer."
        columns={columns()}
      />
    </section>
  );
}
