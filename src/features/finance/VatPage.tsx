import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { formatDate } from '@/shared/utils/format';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { SelectField, TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Section, d } from '@/features/ops-shared/ops-ui';
import { FIN, aed, useFinCan, useFinGet, words } from './finance-api';
import { right } from './finance-ui';
import { PrintExportActions, usePrintColumn } from '@/features/documents/PrintButton';
import { TaxFactsSection } from './TaxFactsSection';
import { GAP_PERM } from './gap-b-api';

/**
 * VAT register and reporting periods (FE-INT-05-B), read only. Source AdvancedFinanceEndpoints.cs (AFE:18-56),
 * VatComplianceService.cs (VCS:32-169); OpenAPI PagedResponseOfVatRegisterRowDto, VatReportingPeriod.
 * Preparing, approving and submitting a return are not offered here (FIN-001 / accountant sign-off).
 */
const DIRECTIONS = ['Input', 'Output', 'ReverseChargeInput', 'ReverseChargeOutput'] as const;
const PAGE = 100;

interface VatRow {
  taxFactId: string;
  documentNumber: string;
  documentType: string;
  partyType?: string | null;
  taxDirection: string;
  taxClassification: string;
  taxRatePercent: number;
  taxableAmountAed: number;
  taxAmountAed: number;
  recoverableAmountAed: number;
  nonrecoverableAmountAed: number;
  dateOfSupply: string;
}
interface VatPeriod {
  id: string;
  periodCode: string;
  jurisdictionCode: string;
  startDate: string;
  endDate: string;
  dueDate?: string | null;
  status: string;
  submittedAtUtc?: string | null;
}

const q = (o: Record<string, string>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v);
  return p.toString();
};

export function VatPage() {
  const can = useFinCan();
  const allowed = can('finance.vat.view');
  const [f, setF] = useState({ fromDate: '', toDate: '', taxDirection: '', vatReportingPeriodId: '' });
  const [page, setPage] = useState(1);
  const set = (k: keyof typeof f) => (v: string) => {
    setPage(1);
    setF((o) => ({ ...o, [k]: v }));
  };
  const periods = useFinGet<VatPeriod[]>(`${FIN}/vat/reporting-periods`, allowed);
  const reg = useFinGet<{ items: VatRow[]; totalCount: number }>(
    `${FIN}/vat/register?${q({ ...f, page: String(page), pageSize: String(PAGE) })}`,
    allowed && !(f.fromDate && f.toDate && f.toDate < f.fromDate),
  );
  const printCol = usePrintColumn<VatPeriod>(
    'VAT_REGISTER',
    (p) => p.id,
    (p) => `VAT register ${p.periodCode}`,
  );
  if (!allowed)
    return (
      <div>
        <PageHeader title="VAT" />
        <StatusMessage kind="denied" title="You do not have permission to view VAT" />
      </div>
    );
  const rows = reg.data?.items ?? [];
  const tax = rows.reduce((s, r) => s + Number(r.taxAmountAed ?? 0), 0);
  return (
    <div className="space-y-6">
      <PageHeader
        title="VAT"
        crumbs={[{ label: 'Finance workbench', to: '/finance' }]}
        description="Tax lines from posted documents and the VAT return periods. Returns are prepared and filed after accountant sign-off."
        actions={<PrintExportActions sourceLabel="VAT" />}
      />
      <Section title="VAT return periods">
        <DataTable
          caption="VAT return periods"
          exportName="VAT return periods"
          rows={periods.data}
          loading={periods.isPending}
          error={periods.error}
          rowKey={(p) => p.id}
          emptyTitle="No VAT periods yet"
          columns={[
            { key: 'c', header: 'Period', cell: (p) => <span className="font-medium">{p.periodCode}</span> },
            { key: 'j', header: 'Jurisdiction', cell: (p) => p.jurisdictionCode, hideOnMobile: true },
            {
              key: 'd',
              header: 'Dates',
              cell: (p) => `${formatDate(p.startDate)} – ${formatDate(p.endDate)}`,
            },
            { key: 'due', header: 'Due', cell: (p) => d(p.dueDate) },
            {
              key: 's',
              header: 'Status',
              cell: (p) => (
                <Badge
                  tone={
                    p.status === 'Open'
                      ? 'info'
                      : p.status === 'Submitted' || p.status === 'Settled'
                        ? 'success'
                        : 'warning'
                  }
                >
                  {words(p.status)}
                </Badge>
              ),
            },
            ...printCol,
          ]}
        />
      </Section>
      <Section title="VAT register">
        <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
          <SelectField
            label="Return period"
            value={f.vatReportingPeriodId}
            onChange={(e) => set('vatReportingPeriodId')(e.target.value)}
            options={[
              { value: '', label: 'All periods' },
              ...(periods.data ?? []).map((p) => ({ value: p.id, label: p.periodCode })),
            ]}
          />
          <SelectField
            label="Direction"
            value={f.taxDirection}
            onChange={(e) => set('taxDirection')(e.target.value)}
            options={[{ value: '', label: 'All' }, ...DIRECTIONS.map((x) => ({ value: x, label: words(x) }))]}
          />
          <TextField
            label="From"
            type="date"
            value={f.fromDate}
            onChange={(e) => set('fromDate')(e.target.value)}
          />
          <TextField
            label="To"
            type="date"
            value={f.toDate}
            onChange={(e) => set('toDate')(e.target.value)}
            error={
              f.fromDate && f.toDate && f.toDate < f.fromDate
                ? 'The end date is before the start date.'
                : undefined
            }
          />
        </Card>
        <DataTable
          caption="VAT register (AED)"
          exportName="VAT register"
          rows={reg.data?.items}
          loading={reg.isPending}
          error={reg.error}
          rowKey={(r) => r.taxFactId}
          emptyTitle="No VAT lines for these filters"
          columns={[
            { key: 'd', header: 'Supply date', cell: (r) => r.dateOfSupply },
            { key: 'n', header: 'Document', cell: (r) => `${r.documentNumber} · ${words(r.documentType)}` },
            { key: 'dir', header: 'Direction', cell: (r) => words(r.taxDirection) },
            {
              key: 'cl',
              header: 'Treatment',
              cell: (r) => `${words(r.taxClassification)} ${r.taxRatePercent}%`,
              hideOnMobile: true,
            },
            { key: 'b', header: 'Taxable', align: right, cell: (r) => aed(r.taxableAmountAed) },
            { key: 't', header: 'VAT', align: right, cell: (r) => aed(r.taxAmountAed) },
            {
              key: 'rc',
              header: 'Recoverable',
              align: right,
              cell: (r) => aed(r.recoverableAmountAed),
              hideOnMobile: true,
            },
          ]}
          footer={
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
              <span className="text-body-s font-semibold">VAT on this page: {aed(tax)} AED</span>
              {reg.data && reg.data.totalCount > PAGE ? (
                <Pagination page={page} pageSize={PAGE} total={reg.data.totalCount} onPageChange={setPage} />
              ) : null}
            </div>
          }
        />
      </Section>
      {can(GAP_PERM.tax) ? <TaxFactsSection periods={(periods.data ?? []).map((p) => p.periodCode)} /> : null}
    </div>
  );
}
