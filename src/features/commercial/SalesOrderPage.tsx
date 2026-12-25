import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { DecisionButton } from '@/shared/ui/DecisionButton';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import {
  DocumentHeader,
  DocumentSection,
  DocumentSummary,
  type HeaderAction,
} from '@/shared/ui/DocumentHeader';
import { TotalsPanel } from '@/shared/ui/DocumentForm';
import { Plus } from 'lucide-react';
import { DataTable } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { useToast } from '@/shared/ui/Toast';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { mutateNumbered } from '@/features/ops-shared/ops-ui';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { ActionDialog, d, dt, type ActionSpec, type Row } from '@/features/ops-shared/ops-ui';
import {
  PACKAGE,
  SERVICE,
  UOM,
  comPath,
  day,
  money,
  today,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  words,
} from './commercial-api';
import { NextStep } from './commercial-ui';
import { PricedLineDialog } from './PricedLineDialog';
import { NetAmount, UnresolvedVatBadge } from './DiscountUi';
import { LineCostCell, ServerCostPanel } from './LineCostSection';
import { hasServerTotals, lineDiscountText, serverTotalRows } from './discounts';
import { SoBadge } from './SalesOrdersPage';
import { AMENDMENT_TYPES, type SalesOrder, type SoLine } from './so-api';
import { usePrintExport } from '@/features/documents/PrintButton';
import { useBrandedPrint } from './branded-print-hook';
import { salesOrderDoc } from './branded-print';
import type { Quotation } from './commercial-api';
import { RemoveLineDialog, lineActionsColumn } from '@/shared/ui/LineItems';
import { editLineLabel, lineGate } from '@/shared/ui/line-items';
import { OpenEditorFromLink } from '@/shared/ui/edit-link';
import { LedgerSummaryPanel } from '@/features/ops-billing/billing-delta';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { newIdempotencyKey } from '@/features/ops-shared/ops-ui';
import {
  JOBS_FROM_SALES_ORDER,
  PERM_JOB_ALLOCATE,
  PERM_JOB_CONVERT,
  jobFromSalesOrderExtra,
} from './conversions';

const LINE_KEEP = [
  'pricingOverrideAuditId',
  'billingProfileId',
  'executionMethodCode',
  'transportMode',
  'expectedServiceDate',
  'rateCardId',
  'rateLineId',
  'rateVersion',
] as const;

/** OP006.02–.04 — sales order: lines, confirm, cancel, execution, billing (FIN-001), amendments, history. */
export function SalesOrderPage() {
  const { id } = useParams({ strict: false });
  const sid = String(id ?? '');
  const can = useComCan();
  const write = useComWrite();
  const toast = useToast();
  const navigate = useNavigate();
  const { principal } = useSession();
  const self = comPath('sales-orders', sid);
  const q = useComGet<SalesOrder>(self, !!sid && can('sales_order.view'));
  const [tab, setTab] = useState('execution');
  const execution = useComGet<Row>(`${self}/execution-status`, tab === 'execution');
  const billing = useComGet<Row>(`${self}/billing-summary`, tab === 'billing');
  const amendments = useComGet<Row[]>(`${self}/amendments`, tab === 'amendments');
  const versions = useComGet<Row[]>(`${self}/versions`, tab === 'versions' && can('sales_order.history'));
  const history = useComGet<Row[]>(`${self}/status-history`, tab === 'history' && can('sales_order.history'));
  const [action, setAction] = useState<ActionSpec>();
  const [adding, setAdding] = useState(false);
  const [amending, setAmending] = useState(false);
  const [removing, setRemoving] = useState<SoLine>();
  // The source quotation's proposal (scope, conditions, documents, terms) prints with the order.
  const fromQuote = q.data?.quotationId ?? '';
  const sourceQuote = useComGet<Quotation>(
    comPath('quotations', fromQuote),
    !!fromQuote && can('quotation.view'),
  );
  const branded = useBrandedPrint((c) => (q.data ? salesOrderDoc(q.data, c, sourceQuote.data) : undefined));
  const pe = usePrintExport({
    documents: [{ code: 'SALES_ORDER', label: 'Sales order' }],
    sourceResourceId: q.data?.id,
    sourceLabel: q.data?.orderNumber ?? 'Sales order',
    primaryAction: branded,
  });
  const crumbs = [{ label: 'Sales orders', to: '/crm/sales-orders' }];
  if (!can('sales_order.view'))
    return (
      <div>
        <PageHeader title="Sales order" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to view sales orders" />
      </div>
    );
  if (q.error)
    return (
      <div>
        <PageHeader title="Sales order" crumbs={[...crumbs, { label: 'Sales order' }]} />
        <ErrorNote error={q.error} />
      </div>
    );
  const so = q.data;
  if (!so) return <StatusMessage kind="loading" title="Loading sales order…" />;
  const stamp = so.concurrencyStamp;
  const draft = so.commercialStatus === 'Draft';
  const manage = draft && can('sales_order.manage');
  const unpriced = so.lines.filter((l) => l.isUnpriced || l.rateSourceType === 'UnpricedDraft').length;
  const ready = so.lines.length > 0 && unpriced === 0;
  const editLine = (l: SoLine): ActionSpec => ({
    title: editLineLabel(so.lines.indexOf(l) + 1, l.description),
    schema: 'UpdateSalesOrderLineRequest',
    method: 'put',
    include: [
      'description',
      'orderedQuantity',
      'unitOfMeasure',
      'unitSellingPrice',
      'manualPriceReason',
      'remarks',
    ],
    required: ['orderedQuantity', 'unitOfMeasure', 'unitSellingPrice'],
    initial: { ...l },
    lookups: { unitOfMeasure: UOM },
    extra: {
      ...Object.fromEntries(LINE_KEEP.map((k) => [k, l[k] ?? null])),
      rateSourceType: l.rateSourceType === 'UnpricedDraft' ? 'Manual' : l.rateSourceType,
      isUnpriced: false,
      concurrencyStamp: stamp,
    },
    check: (b) =>
      l.rateSourceType !== String(b.rateSourceType) || l.rateSourceType === 'Manual'
        ? !String(b.manualPriceReason ?? '').trim()
          ? 'Give the reason for the manual price.'
          : undefined
        : undefined,
    path: comPath('sales-orders', so.id, `/lines/${encodeURIComponent(l.id)}`),
    submitLabel: 'Save line',
    done: 'Line saved',
  });
  const editSpec: ActionSpec = {
    title: 'Edit sales order',
    schema: 'UpdateSalesOrderDraftRequest',
    method: 'put',
    include: [
      'customerPoRef',
      'customerExternalRef',
      'expectedServiceDate',
      'originLocation',
      'destinationLocation',
      'notes',
    ],
    initial: { ...so },
    extra: Object.fromEntries(
      [
        'customerContactId',
        'customerAddressId',
        'projectId',
        'divisionId',
        'ownerUserId',
        'commercialTermsId',
        'paymentTermsId',
        'billingProfileId',
        'executionMethodCode',
        'transportMode',
      ]
        .map((k) => [k, so[k] ?? null] as [string, unknown])
        .concat([['concurrencyStamp', stamp]]),
    ),
    path: self,
    submitLabel: 'Save',
    done: 'Sales order saved',
  };
  // One primary workflow action for the current status (UX-002-C); the rules are unchanged.
  const primary: HeaderAction | undefined =
    draft && can('sales_order.confirm')
      ? {
          label: 'Confirm',
          disabled: !ready,
          title:
            so.lines.length === 0
              ? 'Add at least one line first.'
              : unpriced
                ? 'Price every line first.'
                : undefined,
          onClick: () =>
            setAction({
              title: 'Confirm sales order',
              description:
                'Locks the order as version 1. Changes after this go through amendments. Jobs are created from it in Operations.',
              schema: 'ConfirmSalesOrderRequest',
              include: ['notes'],
              extra: { concurrencyStamp: stamp },
              path: `${self}/confirm`,
              submitLabel: 'Confirm order',
              done: 'Sales order confirmed',
            }),
        }
      : so.commercialStatus === 'Confirmed' && can('sales_order.amend')
        ? { label: 'New amendment', onClick: () => setAmending(true) }
        : undefined;
  // GAP-A: POST /operations/jobs/from-sales-order. The server accepts only a Confirmed order and allocates
  // the remaining quantity of every line when no allocations are sent.
  const createJob =
    so.commercialStatus === 'Confirmed' &&
    hasPermission(principal, PERM_JOB_CONVERT) &&
    hasPermission(principal, PERM_JOB_ALLOCATE)
      ? () =>
          setAction({
            title: 'Create job',
            description:
              'Creates a draft job with the remaining quantity of every line on this order. It is refused when nothing is left to allocate.',
            schema: 'CreateJobFromSalesOrderRequest',
            autoNumber: { field: 'jobNumber', prefix: 'JOB' },
            include: [
              'jobNumber',
              'jobDate',
              'plannedStartUtc',
              'plannedCompletionUtc',
              'priority',
              'remarks',
            ],
            required: ['jobNumber'],
            initial: { jobDate: today() },
            extra: jobFromSalesOrderExtra(so.id, newIdempotencyKey()),
            path: JOBS_FROM_SALES_ORDER,
            submitLabel: 'Create job',
            done: 'Job created as draft',
            onDone: (r) => {
              if (typeof r?.id === 'string')
                void navigate({ to: '/ops/jobs/$jobId', params: { jobId: r.id } });
            },
          })
      : undefined;
  // The header's Edit button and a list row's Edit link (UX-006) open the same editor, on the same rule.
  const openEdit = manage ? () => setAction(editSpec) : undefined;
  return (
    <div className="space-y-5">
      <OpenEditorFromLink onOpen={openEdit} />
      <DocumentHeader
        back={{ to: '/crm/sales-orders', label: 'Sales orders' }}
        title={`Sales order ${so.orderNumber}`}
        status={<SoBadge s={so.commercialStatus} />}
        badges={
          <>
            <Badge tone="neutral">Execution: {words(so.executionStatus)}</Badge>
            <Badge tone="neutral">Version {so.currentVersionNumber}</Badge>
            {unpriced ? <Badge tone="warning">{unpriced} unpriced</Badge> : null}
            <UnresolvedVatBadge d={so} />
          </>
        }
        subtitle={so.customerName ?? so.customerCode ?? undefined}
        edit={openEdit ? { label: 'Edit', onClick: openEdit } : undefined}
        print={pe.printButton}
        primary={primary}
        moreBusy={pe.busy}
        more={[
          createJob && { label: 'Create job', onSelect: createJob },
          ...pe.menuItems,
          so.commercialStatus !== 'Cancelled' &&
            can('sales_order.cancel') && {
              label: 'Cancel order',
              danger: true,
              onSelect: () =>
                setAction({
                  title: 'Cancel sales order',
                  description:
                    'This cannot be undone. It is refused while jobs use the order or have completed work on it.',
                  schema: 'CancelSalesOrderRequest',
                  include: ['reason'],
                  required: ['reason'],
                  extra: { concurrencyStamp: stamp },
                  path: `${self}/cancel`,
                  submitLabel: 'Cancel the order',
                  done: 'Sales order cancelled',
                }),
            },
        ]}
      />
      {pe.node}
      {draft ? (
        <NextStep>
          {so.lines.length === 0
            ? 'Next: add the services ordered (Add line).'
            : unpriced
              ? `Next: price ${unpriced === 1 ? 'the unpriced line' : `the ${unpriced} unpriced lines`}, then confirm the order.`
              : 'Next: confirm the order. After that, changes go through amendments and Operations can create jobs from it.'}
        </NextStep>
      ) : so.commercialStatus === 'Confirmed' ? (
        <NextStep>
          {createJob
            ? 'Confirmed. Create the job from this order (More actions → Create job); follow jobs on the Execution tab.'
            : 'Confirmed. Operations creates the jobs from this order; follow them on the Execution tab.'}{' '}
          Use New amendment to change prices or quantities.
        </NextStep>
      ) : null}
      <DocumentSummary
        partyLabel="Customer"
        party={so.customerName ?? so.customerCode ?? '—'}
        partyDetail={so.customerPoRef ? `Customer PO ${so.customerPoRef}` : undefined}
        facts={[
          { label: 'Order date', value: day(so.orderDate) },
          {
            label: 'Source',
            value:
              so.sourceType === 'Quotation' && so.quotationId ? (
                <Link
                  to="/crm/quotations/$id"
                  params={{ id: so.quotationId }}
                  className="text-brand hover:underline"
                >
                  Quotation {d(so.quotationNumber)}
                </Link>
              ) : so.sourceType === 'Contract' ? (
                `Contract ${d(so.contractNumber)}`
              ) : (
                'Direct'
              ),
          },
          { label: 'Customer PO', value: d(so.customerPoRef) },
          { label: 'Service date', value: day(so.expectedServiceDate) },
          {
            label: 'Route',
            value:
              so.originLocation || so.destinationLocation
                ? `${d(so.originLocation)} → ${d(so.destinationLocation)}`
                : '—',
          },
          ...(so.confirmedAtUtc ? [{ label: 'Confirmed', value: dt(so.confirmedAtUtc) }] : []),
          ...(so.cancelledAtUtc
            ? [{ label: 'Cancelled', value: `${dt(so.cancelledAtUtc)} · ${d(so.cancellationReason)}` }]
            : []),
        ]}
      >
        <dl className="text-body-s">
          <dt className="text-caption font-medium uppercase tracking-wide text-fg-muted">Notes</dt>
          <dd className="mt-1 whitespace-pre-line">{d(so.notes)}</dd>
        </dl>
      </DocumentSummary>
      {write.error && !action && !adding && !amending && !removing ? <ErrorNote error={write.error} /> : null}
      <DocumentSection
        title="Items"
        count={so.lines.length}
        actions={
          <>
            {manage ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setAction({
                      title: 'Add a service package',
                      schema: 'AddSalesOrderPackageRequest',
                      include: ['servicePackageId', 'quantityMultiplier', 'remarks'],
                      required: ['servicePackageId', 'quantityMultiplier'],
                      initial: { quantityMultiplier: 1 },
                      lookups: { servicePackageId: PACKAGE },
                      extra: {
                        defaultRateSourceType: null,
                        componentOverrides: null,
                        concurrencyStamp: stamp,
                      },
                      path: `${self}/packages`,
                      submitLabel: 'Add package',
                      done: 'Package added',
                    })
                  }
                >
                  Add package
                </Button>
                <Button
                  size="sm"
                  variant={ready ? 'secondary' : 'primary'}
                  icon={<Plus aria-hidden="true" />}
                  onClick={() => setAdding(true)}
                >
                  Add line
                </Button>
              </div>
            ) : null}
          </>
        }
      >
        <DataTable
          caption="Lines"
          rows={so.lines}
          rowKey={(l) => l.id}
          emptyTitle="No lines yet"
          columns={[
            {
              key: 's',
              header: 'Item / service details',
              cell: (l) => (
                <div>
                  <span className="font-medium">{l.description}</span>
                  <span className="block text-caption text-fg-muted">
                    {d(l.serviceCode)} · {words(l.serviceCategory)}
                  </span>
                  {l.plannedVendorName ? (
                    <span className="block text-caption text-fg-muted">Vendor: {l.plannedVendorName}</span>
                  ) : null}
                </div>
              ),
            },
            {
              key: 'q',
              header: 'Quantity',
              cell: (l) =>
                `${l.orderedQuantity} ${l.unitOfMeasure}${l.cancelledQuantity ? ` (${l.cancelledQuantity} cancelled)` : ''}`,
            },
            { key: 'r', header: 'Rate', align: 'right', cell: (l) => money(l.unitSellingPrice, l.currency) },
            {
              key: 'src',
              header: 'Priced from',
              hideOnMobile: true,
              cell: (l) => (
                <Badge tone={l.rateSourceType === 'UnpricedDraft' ? 'warning' : 'neutral'}>
                  {words(l.rateSourceType)}
                </Badge>
              ),
            },
            // BE-147: the discount carried from the quotation/contract, read-only.
            ...(so.lines.some((l) => lineDiscountText(l, so.currency))
              ? [
                  {
                    key: 'disc',
                    header: 'Discount',
                    align: 'right' as const,
                    hideOnMobile: true,
                    cell: (l: SoLine) => lineDiscountText(l, l.currency) ?? '—',
                  },
                ]
              : []),
            {
              key: 'a',
              header: 'Amount',
              align: 'right',
              cell: (l) => (
                <NetAmount
                  l={{ ...l, lineAmount: l.lineNetAmount ?? l.commercialAmount }}
                  currency={l.currency}
                />
              ),
            },
            // BE-131: cost columns only when the server shows cost to this user.
            ...(so.costVisible === true
              ? [
                  {
                    key: 'cost',
                    header: 'Cost & margin',
                    align: 'right' as const,
                    hideOnMobile: true,
                    cell: (l: SoLine) => <LineCostCell l={l} currency={so.currency} />,
                  },
                ]
              : []),
            lineActionsColumn<SoLine>({
              n: (l) => so.lines.indexOf(l) + 1,
              name: (l) => l.description,
              edit: (l) =>
                lineGate({
                  permitted: can('sales_order.manage'),
                  statusAllows: draft,
                  lockedReason: l.sourceQuotationLineId
                    ? 'This line comes from the quotation, so its price and quantity stay as quoted. Remove it and add the service again if it needs to change.'
                    : undefined,
                }),
              remove: () => lineGate({ permitted: can('sales_order.manage'), statusAllows: draft }),
              onEdit: (l) => setAction(editLine(l)),
              onRemove: (l) => setRemoving(l),
            }),
          ]}
        />
        <TotalsPanel
          rows={
            hasServerTotals(so)
              ? serverTotalRows(so)
              : [
                  { label: 'Sub total', value: money(so.subtotalAmount, so.currency) },
                  { label: 'VAT', value: 'Added on the invoice', muted: true },
                  {
                    label: `Total before VAT (${so.currency})`,
                    value: money(so.subtotalAmount, so.currency),
                    total: true,
                  },
                ]
          }
        />
        {so.costVisible === true && so.lines.length ? <ServerCostPanel d={so} /> : null}
      </DocumentSection>
      <Tabs
        label="Sales order sections"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'execution', label: 'Execution' },
          { value: 'billing', label: 'Billing' },
          { value: 'amendments', label: 'Amendments' },
          ...(can('sales_order.history')
            ? [
                { value: 'versions', label: 'Versions' },
                { value: 'history', label: 'Status history' },
              ]
            : []),
        ]}
      />
      {tab === 'execution' ? <Execution q={execution} /> : null}
      {tab === 'billing' ? <Billing q={billing} /> : null}
      {tab === 'billing' ? <LedgerSummaryPanel scope={{ salesOrderId: sid }} /> : null}
      {tab === 'amendments' ? <Amendments so={so} q={amendments} /> : null}
      {tab === 'versions' ? (
        <DataTable
          caption="Versions"
          rows={versions.data ?? []}
          loading={versions.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No versions yet — created when the order is confirmed"
          columns={[
            { key: 'v', header: 'Version', cell: (r) => String(r.versionNumber) },
            {
              key: 'a',
              header: 'Amount',
              align: 'right',
              cell: (r) => money(r.totalCommercialAmount, so.currency),
            },
            { key: 'r', header: 'Reason', cell: (r) => d(r.reason) },
            { key: 'w', header: 'When', cell: (r) => dt(r.createdAtUtc) },
          ]}
        />
      ) : null}
      {tab === 'history' ? (
        <DataTable
          caption="Status history"
          rows={history.data ?? []}
          loading={history.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No history"
          columns={[
            { key: 's', header: 'Change', cell: (r) => `${words(r.fromStatus)} → ${words(r.toStatus)}` },
            { key: 'r', header: 'Reason', cell: (r) => d(r.reason) },
            { key: 'w', header: 'When', cell: (r) => dt(r.createdAtUtc) },
          ]}
        />
      ) : null}
      {adding ? (
        <PricedLineDialog
          customerId={so.customerId}
          currency={so.currency}
          effectiveDate={so.expectedServiceDate ?? so.orderDate}
          manual={can('sales_order.manual_price')}
          rateLookup={can('quotation.view')}
          onClose={() => setAdding(false)}
          write={write}
          submit={(l) => ({
            method: 'post',
            path: `${self}/lines`,
            body: {
              line: {
                serviceId: l.serviceId,
                description: l.description,
                orderedQuantity: l.quantity,
                unitOfMeasure: l.unitOfMeasure,
                currency: so.currency,
                pricingOverrideAuditId: null,
                billingProfileId: null,
                executionMethodCode: null,
                transportMode: null,
                expectedServiceDate: null,
                remarks: null,
                ...l.pricing,
              },
              concurrencyStamp: stamp,
            },
          })}
        />
      ) : null}
      {removing ? (
        <RemoveLineDialog
          name={removing.description}
          noun="sales order"
          detail={`${removing.orderedQuantity} ${removing.unitOfMeasure} will be removed and the order total worked out again.`}
          pending={write.isPending}
          error={write.error}
          onClose={() => {
            write.reset();
            setRemoving(undefined);
          }}
          onConfirm={() =>
            write.mutate(
              {
                method: 'delete',
                path: withQuery(comPath('sales-orders', so.id, `/lines/${encodeURIComponent(removing.id)}`), {
                  concurrencyStamp: stamp,
                }),
              },
              {
                onSuccess: () => {
                  toast({ title: `${removing.description} removed` });
                  setRemoving(undefined);
                },
              },
            )
          }
        />
      ) : null}
      {amending ? <AmendmentDialog so={so} onClose={() => setAmending(false)} /> : null}
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}

function Execution({ q }: { q: ReturnType<typeof useComGet<Row>> }) {
  if (q.error) return <ErrorNote error={q.error} />;
  const x = q.data;
  if (!x) return <StatusMessage kind="loading" title="Loading execution…" />;
  return (
    <div className="space-y-3">
      <p role="note" className="text-body-s text-fg-muted">
        {d(x.availabilityMessage)}
      </p>
      <DataTable
        caption="Execution by line"
        rows={(x.lineReferences as Row[] | undefined) ?? []}
        rowKey={(r) => String(r.salesOrderLineId)}
        emptyTitle="No lines"
        columns={[
          { key: 's', header: 'Service', cell: (r) => `${d(r.serviceCode)} · ${d(r.serviceName)}` },
          { key: 'o', header: 'Ordered', cell: (r) => `${d(r.orderedQuantity)} ${d(r.unitOfMeasure)}` },
          { key: 'r', header: 'Left', cell: (r) => d(r.remainingCommercialQuantity) },
          { key: 'a', header: 'On jobs', cell: (r) => d(r.allocatedToJobsQuantity) },
          { key: 'c', header: 'Completed', cell: (r) => d(r.completedQuantity) },
        ]}
      />
    </div>
  );
}

function Billing({ q }: { q: ReturnType<typeof useComGet<Row>> }) {
  if (q.error) return <ErrorNote error={q.error} />;
  const b = q.data;
  if (!b) return <StatusMessage kind="loading" title="Loading billing…" />;
  const cur = b.currency;
  return (
    <Card>
      <CardBody>
        <p role="note" className="mb-3 rounded-lg border border-warning/40 bg-warning/10 p-3 text-body-s">
          {d(b.availabilityMessage)}
        </p>
        <DescriptionList
          columns={3}
          items={[
            { label: 'Order amount', value: money(b.commercialAmount, cur) },
            { label: 'Billing status', value: words(b.billingStatus) },
            {
              label: 'Invoiced',
              value: b.postedInvoiceAmount == null ? 'Not available' : money(b.postedInvoiceAmount, cur),
            },
            {
              label: 'Advances not applied',
              value:
                b.unallocatedAdvanceAmount == null ? 'Not available' : money(b.unallocatedAdvanceAmount, cur),
            },
            {
              label: 'Outstanding',
              value:
                b.outstandingInvoiceBalance == null
                  ? 'Not available'
                  : money(b.outstandingInvoiceBalance, cur),
            },
          ]}
        />
      </CardBody>
    </Card>
  );
}

function Amendments({ so, q }: { so: SalesOrder; q: ReturnType<typeof useComGet<Row[]>> }) {
  const can = useComCan();
  const write = useComWrite();
  const [action, setAction] = useState<ActionSpec>();
  const base = (a: Row, sub: string) =>
    comPath('sales-orders', so.id, `/amendments/${encodeURIComponent(String(a.id))}${sub}`);
  const lineName = (lid: unknown) => so.lines.find((l) => l.id === lid)?.description ?? '—';
  return (
    <>
      {write.error && !action ? <ErrorNote error={write.error} /> : null}
      <DataTable
        caption="Amendments"
        rows={q.data ?? []}
        loading={q.isPending}
        rowKey={(r) => String(r.id)}
        emptyTitle={
          so.commercialStatus === 'Confirmed'
            ? 'No amendments'
            : 'Amendments start once the order is confirmed'
        }
        columns={[
          {
            key: 'n',
            header: 'Amendment',
            cell: (a) => (
              <div>
                <span className="font-medium">{d(a.amendmentNumber)}</span>
                <span className="block text-caption text-fg-muted">
                  {words(a.amendmentType)}
                  {a.affectedLineId ? ` · ${lineName(a.affectedLineId)}` : ''}
                </span>
              </div>
            ),
          },
          { key: 'r', header: 'Reason', cell: (a) => d(a.reason) },
          { key: 'e', header: 'Effective', hideOnMobile: true, cell: (a) => day(a.effectiveDate) },
          { key: 's', header: 'Status', cell: (a) => <SoBadge s={a.status} /> },
          {
            key: 'x',
            header: 'Next step',
            cell: (a) => {
              const s = String(a.status);
              if (s === 'Draft' && can('sales_order.amend'))
                return (
                  <DecisionButton
                    kind="submit"
                    label={`Submit ${String(a.amendmentNumber)}`}
                    onClick={() =>
                      setAction({
                        title: `Submit ${String(a.amendmentNumber)}`,
                        description: 'Someone other than you must approve it.',
                        schema: 'SubmitSalesOrderAmendmentRequest',
                        include: [],
                        extra: { concurrencyStamp: a.concurrencyStamp },
                        path: base(a, '/submit'),
                        submitLabel: 'Submit',
                        done: 'Amendment submitted',
                      })
                    }
                  />
                );
              if (s === 'Submitted' && can('sales_order.amend_approve'))
                return (
                  <DecisionButton
                    kind="approve"
                    verb="Approve / reject"
                    label={`Approve or reject ${String(a.amendmentNumber)}`}
                    onClick={() =>
                      setAction({
                        title: `Decide ${String(a.amendmentNumber)}`,
                        schema: 'ApproveSalesOrderAmendmentRequest',
                        include: ['decision', 'comments'],
                        required: ['decision'],
                        choices: { decision: ['Approved', 'Rejected'] },
                        initial: { decision: 'Approved' },
                        extra: {
                          contentFingerprint: a.contentFingerprint,
                          concurrencyStamp: a.concurrencyStamp,
                        },
                        path: base(a, '/approve'),
                        submitLabel: 'Record decision',
                        done: 'Decision recorded',
                      })
                    }
                  />
                );
              if (s === 'Approved' && can('sales_order.amend_approve'))
                return (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Activate ${String(a.amendmentNumber)}`}
                    onClick={() =>
                      setAction({
                        title: `Activate ${String(a.amendmentNumber)}`,
                        description: 'Applies the change as a new version of the order.',
                        schema: 'ActivateSalesOrderAmendmentRequest',
                        include: [],
                        extra: { concurrencyStamp: a.concurrencyStamp },
                        path: base(a, '/activate'),
                        submitLabel: 'Activate',
                        done: 'Amendment activated',
                      })
                    }
                  >
                    Activate
                  </Button>
                );
              return null;
            },
          },
        ]}
      />
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </>
  );
}

const LINE_TYPES = ['RateChange', 'QuantityChange', 'CancelRemainder'];
const TYPE_HELP: Record<string, string> = {
  RateChange: 'A new price for one line (manual price with a reason).',
  QuantityChange: 'A new ordered quantity for one line; it cannot go below what jobs already use.',
  CancelRemainder: 'Cancel part of what is left on one line.',
  AddService: 'A new service line (manual price with a reason).',
  TermsChange: 'Change the customer PO, the service date or the notes.',
};

/** POST /sales-orders/{id}/amendments (SOE:345-357); proposedValueJson keys per type (SOS:1585-1826). */
function AmendmentDialog({ so, onClose }: { so: SalesOrder; onClose: () => void }) {
  const write = useComWrite();
  const toast = useToast();
  const [type, setType] = useState('QuantityChange');
  const [f, setF] = useState<Record<string, string>>({
    reason: '',
    effectiveDate: '',
    evidenceReference: '',
  });
  const [problem, setProblem] = useState<string>();
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const field = (k: string, label: string, extra: Record<string, unknown> = {}) => (
    <TextField label={label} value={f[k] ?? ''} onChange={(e) => set(k)(e.target.value)} {...extra} />
  );
  const num = (k: string) => Number(f[k]);
  const build = (): Record<string, unknown> | string => {
    switch (type) {
      case 'RateChange':
        if (!(f.price ?? '').trim() || !(num('price') >= 0)) return 'Enter the new price.';
        if (!(f.priceReason ?? '').trim()) return 'Give the reason for the new price.';
        return {
          unitSellingPrice: num('price'),
          rateSourceType: 'Manual',
          manualPriceReason: (f.priceReason ?? '').trim(),
        };
      case 'QuantityChange':
        if (!(num('quantity') > 0)) return 'Enter the new quantity.';
        return { orderedQuantity: num('quantity') };
      case 'CancelRemainder':
        if (!(num('cancel') > 0)) return 'Enter the quantity to cancel.';
        return { cancelQuantity: num('cancel') };
      case 'AddService':
        if (!f.serviceId || !f.uom) return 'Choose the service and the unit.';
        if (!(num('quantity') > 0)) return 'Enter the quantity.';
        if (!(f.price ?? '').trim() || !(f.priceReason ?? '').trim())
          return 'Enter the price and its reason.';
        return {
          serviceId: f.serviceId,
          description: (f.description ?? '').trim() || null,
          orderedQuantity: num('quantity'),
          unitOfMeasure: f.uom,
          currency: so.currency,
          unitSellingPrice: num('price'),
          rateSourceType: 'Manual',
          rateCardId: null,
          rateLineId: null,
          rateVersion: null,
          pricingOverrideAuditId: null,
          isUnpriced: false,
          manualPriceReason: (f.priceReason ?? '').trim(),
          billingProfileId: null,
          executionMethodCode: null,
          transportMode: null,
          expectedServiceDate: null,
          remarks: null,
        };
      default: {
        const v: Record<string, unknown> = {};
        if ((f.po ?? '').trim()) v.customerPoRef = (f.po ?? '').trim();
        if (f.serviceDate) v.expectedServiceDate = f.serviceDate;
        if ((f.notes ?? '').trim()) v.notes = (f.notes ?? '').trim();
        return Object.keys(v).length ? v : 'Change at least one of the terms.';
      }
    }
  };
  const lineType = LINE_TYPES.includes(type);
  return (
    <Dialog
      open
      onClose={() => {
        write.reset();
        onClose();
      }}
      title="New amendment"
      description="Changes a confirmed order after approval. It is saved as a draft to submit."
      size="lg"
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setProblem(undefined);
          if (lineType && !f.lineId) return setProblem('Choose the line.');
          if (!(f.reason ?? '').trim()) return setProblem('Give the reason.');
          const v = build();
          if (typeof v === 'string') return setProblem(v);
          mutateNumbered(
            write,
            'SOA',
            (n) => ({
              method: 'post',
              path: comPath('sales-orders', so.id, '/amendments'),
              body: {
                amendmentNumber: n,
                amendmentType: type,
                affectedLineId: lineType ? f.lineId : null,
                proposedValueJson: JSON.stringify(v),
                effectiveDate: f.effectiveDate || null,
                reason: (f.reason ?? '').trim(),
                evidenceReference: (f.evidenceReference ?? '').trim() || null,
                concurrencyStamp: so.concurrencyStamp,
              },
            }),
            {
              onSuccess: () => {
                toast({ title: 'Amendment saved as draft' });
                onClose();
              },
            },
          );
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <PickField
            label="Change"
            required
            options={AMENDMENT_TYPES.map((t) => ({ value: t, label: words(t) }))}
            value={type}
            onChange={setType}
            hint={TYPE_HELP[type]}
          />
          <AutoNumberField label="Amendment number" />
          {lineType ? (
            <PickField
              label="Line"
              required
              options={so.lines.map((l) => ({
                value: l.id,
                label: `${l.description} · ${l.orderedQuantity} ${l.unitOfMeasure} · ${money(l.unitSellingPrice, l.currency)}`,
              }))}
              value={f.lineId ?? ''}
              onChange={set('lineId')}
            />
          ) : null}
          {type === 'RateChange' ? (
            <>
              {field('price', `New price (${so.currency})`, { required: true, inputMode: 'decimal' })}
              {field('priceReason', 'Why this price', { required: true })}
            </>
          ) : null}
          {type === 'QuantityChange'
            ? field('quantity', 'New quantity', { required: true, inputMode: 'decimal' })
            : null}
          {type === 'CancelRemainder'
            ? field('cancel', 'Quantity to cancel', { required: true, inputMode: 'decimal' })
            : null}
          {type === 'AddService' ? (
            <>
              <LookupPick
                label="Service"
                spec={SERVICE}
                required
                value={f.serviceId ?? ''}
                onChange={set('serviceId')}
              />
              <LookupPick label="Unit" spec={UOM} required value={f.uom ?? ''} onChange={set('uom')} />
              {field('quantity', 'Quantity', { required: true, inputMode: 'decimal' })}
              {field('description', 'Description')}
              {field('price', `Price (${so.currency})`, { required: true, inputMode: 'decimal' })}
              {field('priceReason', 'Why this price', { required: true })}
            </>
          ) : null}
          {type === 'TermsChange' ? (
            <>
              {field('po', 'New customer PO')}
              {field('serviceDate', 'New service date', { type: 'date' })}
              {field('notes', 'New notes')}
            </>
          ) : null}
          {field('effectiveDate', 'Effective from', { type: 'date' })}
          {field('reason', 'Reason', { required: true })}
          {field('evidenceReference', 'Evidence reference', { hint: 'Customer email, signed change form…' })}
        </div>
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={write.isPending}>
            {write.isPending ? 'Saving…' : 'Save amendment'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
