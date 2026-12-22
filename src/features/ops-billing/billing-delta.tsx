import { Link } from '@tanstack/react-router';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ErrorNote } from '@/features/master-data/master-ui';
import {
  BILL,
  billTone,
  linkedInvoiceHref,
  money,
  useBillCan,
  useBillGet,
  withQuery,
  words,
  type LedgerSummary,
  type LinkedInvoice,
} from './billing-api';
import { Badge } from '@/shared/ui/Badge';

/** BE-010 / BE-052: invoices that took the reserved charges, each opening in Accounts when it has a screen. */
export function LinkedInvoices({
  rows,
  caption = 'Linked invoices',
}: {
  rows: LinkedInvoice[];
  caption?: string;
}) {
  return (
    <DataTable
      caption={caption}
      rows={rows}
      rowKey={(r) => r.invoiceDocumentId}
      emptyTitle="No invoice uses these charges yet"
      columns={[
        {
          key: 'n',
          header: 'Invoice',
          cell: (r) => {
            const kind = linkedInvoiceHref(r);
            return kind ? (
              <Link
                to="/finance/docs/$kind/$id"
                params={{ kind, id: r.invoiceDocumentId }}
                className="font-medium text-brand"
              >
                {r.invoiceNumber}
              </Link>
            ) : (
              <span className="font-medium">{r.invoiceNumber}</span>
            );
          },
        },
        { key: 't', header: 'Type', hideOnMobile: true, cell: (r) => words(r.invoiceType) },
        {
          key: 's',
          header: 'Status',
          cell: (r) => <Badge tone={billTone(r.invoiceStatus)}>{words(r.invoiceStatus)}</Badge>,
        },
        {
          key: 'a',
          header: 'Amount taken',
          align: 'right',
          cell: (r) => money(r.allocatedAmount, r.currencyCode),
        },
      ]}
    />
  );
}

/** Short "INV-1, INV-2 (+1)" for list cells. */
export function linkedInvoiceSummary(rows: LinkedInvoice[] | null | undefined): string {
  if (!rows?.length) return '—';
  const names = rows.slice(0, 2).map((r) => r.invoiceNumber);
  return rows.length > 2 ? `${names.join(', ')} (+${rows.length - 2})` : names.join(', ');
}

export type LedgerScope =
  { salesOrderId: string } | { contractId: string } | { jobId: string } | { customerProjectId: string };

/**
 * BE-053: read-only billing ledger summary for a sales order, contract, project or job
 * (GET /operations/billing/ledger-summary). Amounts are the server's; cost and margin show only when the
 * server sends them (profitability rights) and are never shown as zero when withheld.
 */
export function LedgerSummaryPanel({ scope, currencyCode }: { scope: LedgerScope; currencyCode?: string }) {
  const can = useBillCan();
  const allowed = can('view');
  const q = useBillGet<LedgerSummary>(
    withQuery(`${BILL}/ledger-summary`, { ...scope, currencyCode }),
    allowed,
  );
  if (!allowed) return null;
  const s = q.data;
  const cur = s?.currencyCode;
  const amounts: [string, keyof LedgerSummary][] = [
    ['Billable', 'billableAmount'],
    ['Reserved for invoicing', 'reservedAmount'],
    ['On draft invoices', 'draftInvoicedAmount'],
    ['Invoiced (posted)', 'postedInvoicedAmount'],
    ['Still to bill', 'remainingAmount'],
  ];
  const costs: [string, keyof LedgerSummary][] = [
    ['Estimated cost', 'estimatedCostAmount'],
    ['Committed cost', 'committedCostAmount'],
    ['Verified cost', 'verifiedCostAmount'],
    ['Estimated margin', 'estimatedMargin'],
    ['Actual margin', 'actualMargin'],
  ];
  const shownCosts = s ? costs.filter(([, k]) => s[k] != null) : [];
  return (
    <Card>
      <CardHeader
        title="Billing ledger"
        description="What has been earned, reserved and invoiced, from the billing ledger. Read-only."
      />
      <CardBody>
        {q.error ? (
          <ErrorNote error={q.error} />
        ) : !s ? (
          <StatusMessage kind="loading" title="Loading billing ledger…" />
        ) : !s.billingLedgerAvailable ? (
          <StatusMessage kind="empty" title="The billing ledger is not available for this record yet" />
        ) : (
          <div className="space-y-3" data-testid="ledger-summary">
            <dl className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {amounts.map(([label, k]) => (
                <div key={k} className="rounded-lg border border-border-subtle p-3">
                  <dt className="text-caption text-fg-muted">{label}</dt>
                  <dd className="text-body font-semibold tabular-nums">{money(s[k], cur)}</dd>
                </div>
              ))}
            </dl>
            {shownCosts.length ? (
              <dl className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {shownCosts.map(([label, k]) => (
                  <div key={k} className="rounded-lg border border-border-subtle p-3">
                    <dt className="text-caption text-fg-muted">{label}</dt>
                    <dd className="text-body font-semibold tabular-nums">{money(s[k], cur)}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <p className="text-caption text-fg-muted">
              {String(s.chargeCount)} charge{String(s.chargeCount) === '1' ? '' : 's'}
              {shownCosts.length ? '' : ' · cost and margin are not shown for your account'}
            </p>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
