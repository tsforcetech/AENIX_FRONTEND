import { useState } from 'react';
import { Card } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { SelectField } from '@/shared/ui/Field';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { Section, d } from '@/features/ops-shared/ops-ui';
import { aed, useFinGet, words } from './finance-api';
import { right, useNames } from './finance-ui';
import { qs } from './accounts-d-api';
import { GAP_PATH, type TaxFact } from './gap-b-api';

/**
 * GAP-B: sales and purchase tax facts (GET /accounts/tax/sales-facts, /tax/purchase-facts; finance.tax.review),
 * read only. Filing a return is not offered (FIN-001).
 */
export function TaxFactsSection({ periods }: { periods: string[] }) {
  const [side, setSide] = useState<'sales' | 'purchase'>('sales');
  const [period, setPeriod] = useState('');
  const [party, setParty] = useState('');
  const customer = useNames('customers', side === 'sales');
  const vendor = useNames('vendors', side === 'purchase');
  const path =
    side === 'sales'
      ? `${GAP_PATH.salesFacts}?${qs({ taxPeriodCode: period, customerId: party })}`
      : `${GAP_PATH.purchaseFacts}?${qs({ taxPeriodCode: period, vendorId: party })}`;
  const r = useFinGet<TaxFact[]>(path);
  const name = side === 'sales' ? customer : vendor;
  const caption = side === 'sales' ? 'Sales tax facts' : 'Purchase tax facts';
  return (
    <Section title="Tax facts">
      <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <SelectField
          label="Side"
          value={side}
          onChange={(e) => {
            setParty('');
            setSide(e.target.value === 'purchase' ? 'purchase' : 'sales');
          }}
          options={[
            { value: 'sales', label: 'Sales (output)' },
            { value: 'purchase', label: 'Purchases (input)' },
          ]}
        />
        <SelectField
          label="Tax period"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          options={[{ value: '', label: 'All periods' }, ...periods.map((p) => ({ value: p, label: p }))]}
        />
        {side === 'sales' ? (
          <LookupPick
            label="Customer"
            spec={{ resource: 'customers', value: 'id' }}
            value={party}
            onChange={setParty}
            allLabel="All customers"
          />
        ) : (
          <LookupPick
            label="Vendor"
            spec={{ resource: 'vendors', value: 'id' }}
            value={party}
            onChange={setParty}
            allLabel="All vendors"
          />
        )}
      </Card>
      <DataTable
        caption={caption}
        exportName={caption}
        rows={r.data}
        loading={r.isPending}
        error={r.error}
        rowKey={(x) => x.id}
        emptyTitle="No tax facts for these filters"
        columns={[
          { key: 'd', header: 'Supply date', cell: (x) => d(x.dateOfSupply) },
          { key: 'p', header: side === 'sales' ? 'Customer' : 'Vendor', cell: (x) => name(x.partyId) },
          ...(side === 'purchase'
            ? [
                {
                  key: 'ref',
                  header: 'Supplier invoice',
                  cell: (x: TaxFact) => d(x.supplierInvoiceRef),
                  hideOnMobile: true,
                },
              ]
            : []),
          {
            key: 't',
            header: 'Treatment',
            cell: (x) =>
              `${words(x.taxTreatment) || '—'}${x.taxRatePercentage == null ? '' : ` ${String(x.taxRatePercentage)}%`}`,
            hideOnMobile: true,
          },
          {
            key: 'b',
            header: 'Taxable',
            align: right,
            cell: (x) => `${aed(x.taxBaseAmount)} ${x.transactionCurrencyCode ?? ''}`.trim(),
          },
          { key: 'v', header: 'VAT (AED)', align: right, cell: (x) => aed(x.taxAmountAed) },
          ...(side === 'purchase'
            ? [
                {
                  key: 'rc',
                  header: 'Recoverable (AED)',
                  align: right,
                  cell: (x: TaxFact) => aed(x.recoverableAmountAed),
                  hideOnMobile: true,
                },
              ]
            : []),
          { key: 'per', header: 'Period', cell: (x) => d(x.taxPeriodCode), hideOnMobile: true },
          { key: 'f', header: 'Filing', cell: (x) => words(x.filingStatus) || '—' },
        ]}
      />
    </Section>
  );
}
