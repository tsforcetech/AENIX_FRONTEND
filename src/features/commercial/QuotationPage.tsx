import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import { Badge } from '@/shared/ui/Badge';
import { Button, ButtonLink } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import {
  DocumentHeader,
  DocumentSection,
  DocumentSummary,
  type HeaderAction,
} from '@/shared/ui/DocumentHeader';
import { TotalsPanel } from '@/shared/ui/DocumentForm';
import { DataTable } from '@/shared/ui/DataTable';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { ErrorNote } from '@/features/master-data/master-ui';
import { ActionDialog, d, dt, type ActionSpec, type Row } from '@/features/ops-shared/ops-ui';
import {
  COM,
  CURRENCY,
  comKey,
  PACKAGE,
  comPath,
  day,
  money,
  span,
  today,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  words,
  type Quotation,
  type Paged,
  type QuoteLine,
} from './commercial-api';
import { NextStep } from './commercial-ui';
import { ProposalView } from './ProposalView';
import { chargeKindLabel } from './proposal-api';
import { PricedLineDialog } from './PricedLineDialog';
import { QuoteStatus } from './QuotationsPage';
import { usePrintExport } from '@/features/documents/PrintButton';
import { useBrandedPrint } from './branded-print-hook';
import { quotationDoc } from './branded-print';
import { LinesNote, RemoveLineDialog, lineActionsColumn } from '@/shared/ui/LineItems';
import { editLineLabel, lineGate } from '@/shared/ui/line-items';
import { useToast } from '@/shared/ui/Toast';
import { Plus } from 'lucide-react';
import { currentPricing, quoteLineBody, quoteLinesEditable, quoteTotals, submitBlock } from './quote-lines';
import { OpenEditorFromLink } from '@/shared/ui/edit-link';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { OverrideBadge, RequestOverrideDialog } from './PriceOverride';
import { DocumentDiscountDialog, NetAmount, UnresolvedVatBadge } from './DiscountUi';
import { LineCostCell, ServerCostPanel } from './LineCostSection';
import { COST_MANAGE_PERMS } from './line-cost-save';
import { documentDiscountText, hasServerTotals, lineDiscountText, serverTotalRows } from './discounts';
import {
  OVERRIDES,
  OVERRIDE_PERM,
  appliedPricing,
  canRequestOverride,
  overrideForLine,
  overrideState,
  type PriceOverride,
} from './price-override';

const OPEN = ['Draft', 'Submitted', 'Approved', 'Issued', 'Rejected'];

/** OP003.02–.05 — quotation detail: lines, pricing, submit/approve/accept/cancel, revisions, preview. */
export function QuotationPage() {
  const { id } = useParams({ strict: false });
  const qid = String(id ?? '');
  const can = useComCan();
  const write = useComWrite();
  const self = comPath('quotations', qid);
  const q = useComGet<Quotation>(self, !!qid && can('quotation.view'));
  const [tab, setTab] = useState('revisions');
  const navigate = useNavigate();
  // LIVE-042: the revisions endpoint can fail (500) on live; the section degrades quietly — no retry,
  // no refetch on focus, and no page-level error.
  const revisions = useQuery<Row[]>({
    queryKey: [...comKey, `${self}/revisions`],
    enabled: tab === 'revisions',
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) => api.get<Row[]>(`${self}/revisions`, { signal }),
  });
  const approvals = useComGet<Row[]>(`${self}/approvals`, tab === 'approvals');
  const history = useComGet<Row[]>(`${self}/status-history`, tab === 'history' && can('history.view'));
  const preview = useComGet<Row>(`${self}/preview`, tab === 'preview');
  const [action, setAction] = useState<ActionSpec>();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<QuoteLine>();
  const [removing, setRemoving] = useState<QuoteLine>();
  const [proposing, setProposing] = useState<QuoteLine>();
  const [docDiscount, setDocDiscount] = useState(false);
  const toast = useToast();
  // BE-153: price override requests raised on this quotation (pricing.override or selling-rate view).
  const { principal } = useSession();
  const mayRequest = hasPermission(principal, OVERRIDE_PERM);
  const overrides = useComGet<Paged<PriceOverride>>(
    withQuery(OVERRIDES, { sourceDocumentType: 'Quotation', sourceDocumentId: qid, pageSize: '100' }),
    !!qid && can('quotation.view') && (mayRequest || hasPermission(principal, 'pricing.selling_rate.view')),
  );
  const branded = useBrandedPrint((c) => (q.data ? quotationDoc(q.data, c) : undefined));
  const pe = usePrintExport({
    documents: [{ code: 'QUOTATION', label: 'Quotation' }],
    sourceResourceId: q.data?.id,
    sourceLabel: q.data?.quotationNumber ?? 'Quotation',
    primaryAction: branded,
  });
  const crumbs = [{ label: 'Quotations', to: '/crm/quotations' }];
  if (!can('quotation.view'))
    return (
      <div>
        <PageHeader title="Quotation" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to view quotations" />
      </div>
    );
  if (q.error)
    return (
      <div>
        <PageHeader title="Quotation" crumbs={[...crumbs, { label: 'Quotation' }]} />
        <ErrorNote error={q.error} />
      </div>
    );
  const x = q.data;
  if (!x) return <StatusMessage kind="loading" title="Loading quotation…" />;
  const stamp = x.concurrencyStamp;
  const draft = quoteLinesEditable(x.status);
  const totals = quoteTotals(x.lines);
  const unpriced = totals.unpricedCount;
  const ready = totals.complete;
  const blocked = submitBlock(x.lines);
  // PUT/DELETE …/lines/{lineId} (handoff v1.7 §6.1): draft quotations, commercial.quotation.manage.
  const quoteGate = lineGate({ permitted: can('quotation.manage'), statusAllows: draft });
  // BE-131: cost only when the server says this user may see it (false/null = hidden, never zero).
  const costVisible = x.costVisible === true;
  const costProps = (l?: QuoteLine) => ({
    visible: costVisible,
    manual: COST_MANAGE_PERMS.some((p) => hasPermission(principal, p)),
    vendorId: l?.plannedVendorId ?? null,
    hasCost: !!l?.costSourceType,
  });
  const viaQuery = (sub: string) => withQuery(`${self}${sub}`, { concurrencyStamp: stamp });
  const ovrOf = (l: QuoteLine) => overrideState(l, overrideForLine(l, overrides.data?.items ?? []));
  const applyOverride = (l: QuoteLine, o: PriceOverride) =>
    write.mutate(
      {
        method: 'put',
        path: withQuery(comPath('quotations', x.id, `/lines/${encodeURIComponent(l.id)}`), {
          concurrencyStamp: stamp,
        }),
        body: quoteLineBody(
          l,
          {
            serviceId: l.serviceId,
            description: l.description,
            quantity: Number(l.quantity),
            unitOfMeasure: l.unitOfMeasure,
            pricing: appliedPricing(l, o),
          },
          x.currency,
          stamp,
        ),
      },
      { onSuccess: () => toast({ title: `Approved price applied to ${l.description}` }) },
    );
  const submitSpec: ActionSpec = {
    title: 'Submit for approval',
    description: 'The quotation is locked for approval. Someone other than you must approve it.',
    schema: 'SubmitQuotationRequest',
    include: [],
    extra: { concurrencyStamp: stamp },
    path: viaQuery('/submit'),
    submitLabel: 'Submit',
    done: 'Submitted for approval',
  };
  // One primary workflow action for the current status (UX-002-C); the rules are unchanged.
  const primary: HeaderAction | undefined =
    draft && can('quotation.submit')
      ? {
          label: 'Submit',
          disabled: !ready,
          title: blocked,
          onClick: () => setAction(submitSpec),
        }
      : x.status === 'Submitted' && can('quotation.approve')
        ? {
            label: 'Approve / reject',
            onClick: () =>
              setAction({
                title: 'Approve or reject',
                description: 'You cannot approve a quotation you created or submitted.',
                schema: 'ApproveQuotationRequest',
                include: ['decision', 'comments'],
                required: ['decision'],
                choices: { decision: ['Approved', 'Rejected'] },
                initial: { decision: 'Approved' },
                extra: { contentFingerprint: x.contentFingerprint, concurrencyStamp: stamp },
                path: viaQuery('/approve'),
                submitLabel: 'Record decision',
                done: 'Decision recorded',
              }),
          }
        : (x.status === 'Approved' || x.status === 'Issued') && can('quotation.accept')
          ? {
              label: 'Record acceptance',
              onClick: () =>
                setAction({
                  title: 'Record customer acceptance',
                  description: `Valid until ${day(x.validUntil)}. Give the evidence (signed copy reference, email, PO number) and who signed for the customer.`,
                  schema: 'AcceptQuotationRequest',
                  include: ['acceptanceEvidence', 'acceptedByName', 'acceptedByDesignation', 'acceptedDate'],
                  required: ['acceptanceEvidence'],
                  initial: { acceptedDate: today() },
                  labels: {
                    acceptedByName: 'Signed by (name)',
                    acceptedByDesignation: 'Position',
                    acceptedDate: 'Date signed',
                  },
                  extra: { concurrencyStamp: stamp },
                  path: viaQuery('/accept'),
                  submitLabel: 'Record acceptance',
                  done: 'Acceptance recorded',
                }),
            }
          : undefined;
  // The header's Edit button and a list row's Edit link (UX-006) open the same editor, on the same rule.
  const openEdit =
    draft && can('quotation.manage')
      ? () =>
          setAction({
            title: 'Edit quotation',
            description: 'The proposal, terms, documents and bank are changed with “Edit proposal”.',
            schema: 'UpdateQuotationRequest',
            method: 'put',
            include: [
              'contactPerson',
              'contactEmail',
              'contactPhone',
              'currency',
              'validFrom',
              'validUntil',
              'paymentTermsDays',
            ],
            initial: { ...x },
            lookups: { currency: CURRENCY },
            // Omitted structured fields keep what is saved (COMMERCIAL-006 update semantics).
            extra: {
              concurrencyStamp: stamp,
              proposalDetails: undefined,
              requiredDocuments: undefined,
              commercialTermClauses: undefined,
              warehouseId: undefined,
              remittanceBankAccountId: undefined,
              commercialTermsId: undefined,
              commercialTerms: undefined,
              remarks: undefined,
            },
            path: self,
            submitLabel: 'Save',
            done: 'Quotation saved',
          })
      : undefined;
  const canAddLine = draft && can('quotation.manage');
  const canAddPackage = draft && can('quotation.package_manage');
  return (
    <div className="space-y-5">
      <OpenEditorFromLink onOpen={openEdit} />
      <DocumentHeader
        back={{ to: '/crm/quotations', label: 'Quotations' }}
        title={`Quotation ${x.quotationNumber}`}
        status={<QuoteStatus s={x.status} />}
        badges={
          <>
            <Badge tone="neutral">Revision {x.currentRevisionNumber}</Badge>
            {unpriced ? <Badge tone="warning">{unpriced} unpriced</Badge> : null}
            <UnresolvedVatBadge d={x} />
          </>
        }
        subtitle={x.customerName ?? x.customerCode ?? undefined}
        edit={openEdit ? { label: 'Edit', onClick: openEdit } : undefined}
        print={pe.printButton}
        primary={primary}
        moreBusy={pe.busy}
        more={[
          can('quotation.manage') && {
            label: 'Duplicate quotation',
            onSelect: () =>
              setAction({
                title: 'Duplicate quotation',
                description:
                  'Makes a new draft with the same customer, proposal and lines. Approvals, the enquiry link and orders are not copied; rates are checked again unless you untick it.',
                schema: 'DuplicateQuotationRequest',
                include: ['quotationDate', 'validFrom', 'validUntil', 'revalidateRates'],
                initial: { quotationDate: today(), validFrom: today(), revalidateRates: true },
                extra: { newQuotationNumber: null },
                labels: { revalidateRates: 'Look up the rates again' },
                path: comPath('quotations', x.id, '/duplicate'),
                submitLabel: 'Duplicate',
                done: 'Quotation duplicated',
                onDone: (r: unknown) => {
                  const id = (r as { id?: string } | null)?.id;
                  if (id) void navigate({ to: '/crm/quotations/$id', params: { id } });
                },
              }),
          },
          can('config.manage') && {
            label: 'Save as template',
            onSelect: () => void navigate({ to: '/crm/quotation-templates/new', search: { from: x.id } }),
          },
          can('quotation.manage') && {
            label: 'Copy to new quotation',
            onSelect: () => void navigate({ to: '/crm/quotations/new', search: { copyFrom: x.id } }),
          },
          OPEN.includes(x.status) &&
            can('quotation.revise') && {
              label: 'New revision',
              onSelect: () =>
                setAction({
                  title: 'New revision',
                  description:
                    'Copies the lines into a new draft revision; the current one stays in the history.',
                  schema: 'CreateQuotationRevisionRequest',
                  include: ['reason'],
                  extra: { concurrencyStamp: stamp },
                  path: viaQuery('/revisions'),
                  submitLabel: 'Create revision',
                  done: 'New revision created',
                }),
            },
          ...pe.menuItems,
          OPEN.includes(x.status) &&
            can('quotation.manage') && {
              label: 'Cancel quotation',
              danger: true,
              onSelect: () =>
                setAction({
                  title: 'Cancel quotation',
                  description:
                    'The customer can no longer accept it. This cannot be undone; give the reason.',
                  schema: 'CancelQuotationRequest',
                  include: ['reason'],
                  required: ['reason'],
                  extra: { concurrencyStamp: stamp },
                  path: viaQuery('/cancel'),
                  submitLabel: 'Cancel the quotation',
                  done: 'Quotation cancelled',
                }),
            },
        ]}
      />
      {pe.node}
      {draft && unpriced && !can('quotation.manage') ? (
        <p role="note" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-body-s">
          {unpriced} line{unpriced > 1 ? 's are' : ' is'} not priced yet. The quotation can be submitted once
          every line has a price.
        </p>
      ) : null}
      {draft && ready ? (
        <NextStep>Next: submit it for approval. Someone other than you approves it.</NextStep>
      ) : x.status === 'Submitted' ? (
        <NextStep>Waiting for approval by someone other than the person who submitted it.</NextStep>
      ) : x.status === 'Approved' || x.status === 'Issued' ? (
        <NextStep>Next: send it to the customer and record their acceptance when they agree.</NextStep>
      ) : x.status === 'Accepted' ? (
        <NextStep
          action={
            <div className="flex flex-wrap gap-2">
              {can('sales_order.view') ? (
                <ButtonLink to="/crm/sales-orders" size="sm" variant="secondary">
                  Sales orders
                </ButtonLink>
              ) : null}
              {can('contract.view') ? (
                <ButtonLink to="/crm/contracts" size="sm" variant="secondary">
                  Contracts
                </ButtonLink>
              ) : null}
            </div>
          }
        >
          Accepted. Next: order it (Sales orders → From quotation) or turn it into a contract (Contracts →
          From quotation).
        </NextStep>
      ) : null}
      <DocumentSummary
        partyLabel="Customer"
        party={x.customerName ?? x.customerCode ?? '—'}
        partyDetail={
          [x.contactPerson, x.contactEmail, x.contactPhone].filter(Boolean).join(' · ') || undefined
        }
        facts={[
          { label: 'Quotation date', value: day(x.quotationDate) },
          { label: 'Valid', value: span(x.validFrom, x.validUntil) },
          { label: 'Payment terms', value: x.paymentTermsDays != null ? `${x.paymentTermsDays} days` : '—' },
          {
            label: 'Enquiry',
            value: x.enquiryId ? (
              <Link
                to="/crm/enquiries/$id"
                params={{ id: x.enquiryId }}
                className="text-brand hover:underline"
              >
                {x.enquiryNumber ?? 'Open enquiry'}
              </Link>
            ) : (
              '—'
            ),
          },
          { label: 'Currency', value: x.currency },
          ...(x.acceptedByName || x.acceptedDate
            ? [
                {
                  label: 'Accepted by',
                  value:
                    [x.acceptedByName, x.acceptedByDesignation].filter(Boolean).join(', ') +
                    (x.acceptedDate ? ` · ${day(x.acceptedDate)}` : ''),
                },
              ]
            : []),
        ]}
      />
      {write.error && !action ? <ErrorNote error={write.error} /> : null}
      <DocumentSection
        title="Items"
        count={x.lines.length}
        actions={
          <>
            {canAddLine || canAddPackage ? (
              <div className="flex flex-wrap gap-2">
                {canAddLine && x.lines.length ? (
                  <Button size="sm" variant="secondary" onClick={() => setDocDiscount(true)}>
                    {documentDiscountText(x)
                      ? `Discount on total (${documentDiscountText(x)})`
                      : 'Discount on total'}
                  </Button>
                ) : null}
                {canAddPackage ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setAction({
                        title: 'Add a service package',
                        description: 'Adds the package’s services as lines, priced by the package rules.',
                        schema: 'AddQuotationPackageRequest',
                        include: [
                          'servicePackageId',
                          'quantityMultiplier',
                          'discountPercent',
                          'discountAmount',
                          'remarks',
                        ],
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
                ) : null}
                {canAddLine ? (
                  <Button
                    size="sm"
                    variant={ready ? 'secondary' : 'primary'}
                    icon={<Plus aria-hidden="true" />}
                    onClick={() => setAdding(true)}
                  >
                    Add line
                  </Button>
                ) : null}
              </div>
            ) : null}
          </>
        }
      >
        {draft && can('quotation.manage') && unpriced ? (
          <LinesNote>
            <strong className="block font-semibold">
              {unpriced} line{unpriced > 1 ? 's are' : ' is'} not priced yet — the quotation can be submitted
              once every line has a price.
            </strong>
            Use the pencil on a line to price it, or the bin to remove it.
          </LinesNote>
        ) : null}
        <DataTable
          caption="Lines"
          rows={x.lines}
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
                    {d(l.serviceCode)} · {d(l.serviceName)}
                    {l.chargeKind ? ` · ${chargeKindLabel(l.chargeKind)}` : ''}
                    {l.rateDisplayText ? ` · ${l.rateDisplayText}` : ''}
                  </span>
                  {l.plannedVendorName ? (
                    <span className="block text-caption text-fg-muted">Vendor: {l.plannedVendorName}</span>
                  ) : null}
                </div>
              ),
            },
            { key: 'q', header: 'Quantity', cell: (l) => `${l.quantity} ${l.unitOfMeasure}` },
            { key: 'r', header: 'Rate', align: 'right', cell: (l) => money(l.unitSellingPrice, l.currency) },
            {
              key: 'src',
              header: 'Priced from',
              hideOnMobile: true,
              cell: (l) => (
                <div>
                  <Badge tone={l.isUnpriced || l.rateSourceType === 'UnpricedDraft' ? 'warning' : 'neutral'}>
                    {l.isUnpriced || l.rateSourceType === 'UnpricedDraft'
                      ? 'Not priced yet'
                      : l.rateSourceType === 'Override'
                        ? 'Approved price'
                        : words(l.rateSourceType)}
                  </Badge>
                  {l.rateSourceType === 'Override' ? null : (
                    <OverrideBadge st={ovrOf(l)} currency={x.currency} />
                  )}
                </div>
              ),
            },
            ...(x.lines.some((l) => lineDiscountText(l, x.currency))
              ? [
                  {
                    key: 'disc',
                    header: 'Discount',
                    align: 'right' as const,
                    hideOnMobile: true,
                    cell: (l: QuoteLine) => lineDiscountText(l, l.currency) ?? '—',
                  },
                ]
              : []),
            {
              key: 'a',
              header: 'Amount',
              align: 'right',
              cell: (l) =>
                l.isUnpriced || l.rateSourceType === 'UnpricedDraft' ? (
                  <span className="text-fg-muted">Not priced</span>
                ) : (
                  <NetAmount l={l} currency={l.currency} />
                ),
            },
            ...(costVisible
              ? [
                  {
                    key: 'cost',
                    header: 'Cost & margin',
                    align: 'right' as const,
                    hideOnMobile: true,
                    cell: (l: QuoteLine) => <LineCostCell l={l} currency={x.currency} />,
                  },
                ]
              : []),
            lineActionsColumn<QuoteLine>({
              n: (l) => x.lines.indexOf(l) + 1,
              name: (l) => l.description,
              edit: () => quoteGate,
              remove: () => quoteGate,
              onEdit: (l) => {
                write.reset();
                setEditing(l);
              },
              onRemove: (l) => {
                write.reset();
                setRemoving(l);
              },
              extra: (l) => {
                if (!draft) return null;
                const st = ovrOf(l);
                if (st.kind === 'approved' && can('quotation.manage'))
                  return (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={write.isPending}
                      aria-label={`Apply approved price to line ${x.lines.indexOf(l) + 1}`}
                      onClick={() => {
                        write.reset();
                        applyOverride(l, st.o);
                      }}
                    >
                      Apply approved price
                    </Button>
                  );
                return mayRequest && canRequestOverride(l, st) ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Request a different price for line ${x.lines.indexOf(l) + 1}`}
                    onClick={() => setProposing(l)}
                  >
                    Request a different price
                  </Button>
                ) : null;
              },
            }),
          ]}
        />
        {/* A priced subtotal is never presented as the quotation total while lines are unpriced. */}
        <TotalsPanel
          rows={
            totals.complete && hasServerTotals(x)
              ? serverTotalRows(x)
              : totals.complete || !x.lines.length
                ? [
                    { label: 'Sub total', value: money(x.subtotalAmount, x.currency) },
                    { label: 'VAT', value: 'Added on the invoice', muted: true },
                    {
                      label: `Total before VAT (${x.currency})`,
                      value: money(x.subtotalAmount, x.currency),
                      total: true,
                    },
                  ]
                : [
                    {
                      label: `Priced lines (${totals.pricedCount} of ${x.lines.length})`,
                      value: money(totals.pricedSubtotal, x.currency),
                    },
                    {
                      label: 'Not priced yet',
                      value: `${unpriced} line${unpriced > 1 ? 's' : ''}`,
                      muted: true,
                    },
                    {
                      label: `Total (${x.currency})`,
                      value: 'Incomplete until every line is priced',
                      total: true,
                    },
                  ]
          }
        />
      </DocumentSection>
      {costVisible && x.lines.length ? <ServerCostPanel d={x} /> : null}
      <DocumentSection
        title="Proposal and terms"
        actions={
          draft && can('quotation.manage') ? (
            <ButtonLink to="/crm/quotations/$id/proposal" params={{ id: x.id }} size="sm" variant="secondary">
              Edit proposal
            </ButtonLink>
          ) : undefined
        }
      >
        <ProposalView q={x} />
      </DocumentSection>
      <Tabs
        label="Quotation sections"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'preview', label: 'Preview' },
          { value: 'revisions', label: 'Revisions' },
          { value: 'approvals', label: 'Approvals' },
          ...(can('history.view') ? [{ value: 'history', label: 'Status history' }] : []),
        ]}
      />
      {tab === 'preview' ? <Preview q={preview} /> : null}
      {tab === 'revisions' && revisions.error ? (
        <p role="status" className="rounded-lg border border-border-subtle p-3 text-body-s text-fg-muted">
          Revision history is unavailable right now.
        </p>
      ) : tab === 'revisions' ? (
        <DataTable
          caption="Revisions"
          rows={revisions.data ?? []}
          loading={revisions.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No revisions"
          columns={[
            { key: 'n', header: 'Revision', cell: (r) => String(r.revisionNumber) },
            { key: 'r', header: 'Reason', cell: (r) => d(r.reason) },
            { key: 'a', header: 'Amount', align: 'right', cell: (r) => money(r.subtotalAmount, r.currency) },
            { key: 's', header: 'Status', cell: (r) => <QuoteStatus s={r.status} /> },
            { key: 'w', header: 'Created', cell: (r) => dt(r.createdAtUtc) },
          ]}
        />
      ) : null}
      {tab === 'approvals' ? (
        <DataTable
          caption="Approvals"
          rows={approvals.data ?? []}
          loading={approvals.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No decisions yet"
          columns={[
            { key: 'n', header: 'Revision', cell: (r) => String(r.revisionNumber) },
            { key: 'd', header: 'Decision', cell: (r) => <QuoteStatus s={r.decision} /> },
            { key: 'c', header: 'Comments', cell: (r) => d(r.approverComments) },
            { key: 'w', header: 'When', cell: (r) => dt(r.decidedAtUtc) },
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
            { key: 'n', header: 'Revision', cell: (r) => String(r.revisionNumber) },
            { key: 's', header: 'Change', cell: (r) => `${words(r.fromStatus)} → ${words(r.toStatus)}` },
            { key: 'r', header: 'Reason', cell: (r) => d(r.reason) },
            { key: 'w', header: 'When', cell: (r) => dt(r.createdAtUtc) },
          ]}
        />
      ) : null}
      {adding ? (
        <PricedLineDialog
          customerId={x.customerId}
          currency={x.currency}
          effectiveDate={x.validFrom}
          manual={can('quotation.manual_price')}
          rateLookup={can('quotation.view')}
          discount={{ suggest: true }}
          cost={costProps()}
          scope={{ projectId: x.customerProjectId, warehouseId: x.warehouseId }}
          onClose={() => setAdding(false)}
          write={write}
          submit={(l) => ({
            method: 'post',
            path: withQuery(`${COM}/quotations/${encodeURIComponent(x.id)}/lines`, {
              concurrencyStamp: x.concurrencyStamp,
            }),
            body: {
              serviceId: l.serviceId,
              description: l.description,
              quantity: l.quantity,
              unitOfMeasure: l.unitOfMeasure,
              currency: x.currency,
              pricingOverrideAuditId: null,
              remarks: null,
              concurrencyStamp: x.concurrencyStamp,
              ...l.pricing,
              ...l.extra,
            },
          })}
        />
      ) : null}
      {editing ? (
        <PricedLineDialog
          key={editing.id}
          customerId={x.customerId}
          currency={x.currency}
          effectiveDate={x.validFrom}
          manual={can('quotation.manual_price')}
          rateLookup={can('quotation.view')}
          discount={{
            type: editing.discountType ?? (editing.discountAmount ? 'Amount' : null),
            value: editing.discountValue ?? editing.discountAmount,
          }}
          cost={costProps(editing)}
          scope={{
            projectId: editing.customerProjectId ?? x.customerProjectId,
            warehouseId: editing.warehouseId ?? x.warehouseId,
          }}
          onClose={() => setEditing(undefined)}
          write={write}
          initial={{
            label: editLineLabel(x.lines.indexOf(editing) + 1, editing.description),
            serviceId: editing.serviceId,
            description: editing.description,
            quantity: Number(editing.quantity),
            unitOfMeasure: editing.unitOfMeasure,
            pricing: currentPricing(editing),
          }}
          submit={(l) => ({
            method: 'put',
            path: withQuery(comPath('quotations', x.id, `/lines/${encodeURIComponent(editing.id)}`), {
              concurrencyStamp: stamp,
            }),
            body: quoteLineBody(editing, l, x.currency, stamp),
          })}
        />
      ) : null}
      {docDiscount ? <DocumentDiscountDialog q={x} onClose={() => setDocDiscount(false)} /> : null}
      {proposing ? (
        <RequestOverrideDialog
          quotation={x}
          line={proposing}
          label={`Line ${x.lines.indexOf(proposing) + 1} · ${proposing.description}`}
          onClose={() => setProposing(undefined)}
        />
      ) : null}
      {removing ? (
        <RemoveLineDialog
          name={removing.description}
          noun="quotation"
          detail={`${removing.quantity} ${removing.unitOfMeasure} will be removed and the quotation total worked out again.`}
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
                path: withQuery(comPath('quotations', x.id, `/lines/${encodeURIComponent(removing.id)}`), {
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
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}

function Preview({ q }: { q: ReturnType<typeof useComGet<Row>> }) {
  if (q.error) return <ErrorNote error={q.error} />;
  const p = q.data;
  if (!p) return <StatusMessage kind="loading" title="Loading preview…" />;
  const lines = (p.lines as Row[] | undefined) ?? [];
  return (
    <Card>
      <CardBody>
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-title-s font-semibold">{d(p.companyName)}</p>
              <p className="text-caption text-fg-muted">
                {p.companyTrn ? `TRN ${String(p.companyTrn)}` : null}
              </p>
            </div>
            <div className="text-right text-body-s">
              <p className="font-semibold">
                Quotation {d(p.quotationNumber)} · rev {d(p.revisionNumber)}
              </p>
              <p>
                {d(p.quotationDate)} · valid {d(p.validFrom)} → {d(p.validUntil)}
              </p>
              {p.isExpired ? <Badge tone="danger">Expired</Badge> : null}
            </div>
          </div>
          <p className="text-body-s">
            To: <span className="font-medium">{d(p.customerName)}</span>
            {p.contactPerson ? ` · ${String(p.contactPerson)}` : ''}
          </p>
          <DataTable
            caption="Quoted services"
            rows={lines}
            rowKey={(r) => String(r.lineId)}
            emptyTitle="No lines"
            columns={[
              { key: 'd', header: 'Description', cell: (r) => d(r.description) },
              { key: 'q', header: 'Quantity', cell: (r) => `${d(r.quantity)} ${d(r.unitOfMeasure)}` },
              {
                key: 'r',
                header: 'Rate',
                align: 'right',
                cell: (r) => money(r.unitSellingPrice, r.currency),
              },
              { key: 'a', header: 'Amount', align: 'right', cell: (r) => money(r.lineAmount, r.currency) },
            ]}
          />
          <p className="text-right font-semibold">Subtotal {money(p.subtotalAmount, p.currency)}</p>
          <p role="note" className="text-caption text-fg-muted">
            {d(p.taxStatusNote)}
          </p>
          <p className="text-body-s">
            Payment terms: {d(p.paymentTermsDays)} days. {d(p.commercialTerms)}
          </p>
          <Button variant="secondary" onClick={() => window.print()}>
            Print
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
