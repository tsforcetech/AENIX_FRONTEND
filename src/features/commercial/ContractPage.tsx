import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { DecisionButton } from '@/shared/ui/DecisionButton';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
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
  addDays,
  comPath,
  day,
  money,
  span,
  today,
  useComCan,
  useComGet,
  useComWrite,
  words,
} from './commercial-api';
import {
  AMENDMENT_TYPE,
  BILLING_PROFILE,
  COMMERCIAL_TERMS,
  CONTRACT_MOVES,
  CONTRACT_TYPE,
  DOCUMENT_TYPE,
  PAYMENT_TERMS,
  RENEWAL_TYPES,
  contractMovePerm,
  type Contract,
} from './contract-api';
import { EditLinkToPage, NextStep } from './commercial-ui';
import { StatusBadge } from './ContractsPage';
import { PricedLineDialog } from './PricedLineDialog';
import { UnresolvedVatBadge } from './DiscountUi';
import { ServerCostPanel } from './LineCostSection';
import { hasServerTotals, lineDiscountText, serverTotalRows } from './discounts';
import { TotalsPanel } from '@/shared/ui/DocumentForm';
import { usePrintExport } from '@/features/documents/PrintButton';
import { DocumentHeader, DocumentSummary, type HeaderAction } from '@/shared/ui/DocumentHeader';
import { Plus } from 'lucide-react';
import { lineActionsColumn } from '@/shared/ui/LineItems';
import { lineGate } from '@/shared/ui/line-items';
import { LedgerSummaryPanel } from '@/features/ops-billing/billing-delta';
import { useSession } from '@/shared/auth/session';
import { rateLookupTypes } from '@/features/pricing-rates/rate-lookup-access';
import { hasPermission } from '@/shared/permissions/permissions';
import { ContractConvertDialog, type ContractConvertKind } from './ContractConvertDialog';
import { PERM_JOB_CONVERT } from './conversions';

type Can = (p: string) => boolean;

/**
 * Submit → approve/reject (content fingerprint) → activate, shared by contract amendments (CEE:319-345) and
 * renewals (CEE:398-424). Approval needs commercial.contract.amend_approve; activation needs `activatePerm`.
 */
function flowButton(
  r: Row,
  label: string,
  base: string,
  can: Can,
  submitPerm: string,
  activatePerm: string,
  kind: 'amendment' | 'renewal',
): ActionSpec | undefined {
  const cap = kind === 'amendment' ? 'Amendment' : 'Renewal';
  const stamp = { concurrencyStamp: r.concurrencyStamp };
  const s = String(r.status);
  if (s === 'Draft' && can(submitPerm))
    return {
      title: `Submit ${label}`,
      description: 'Someone other than the person who prepared or submitted it must approve it.',
      schema: `Submit${kind === 'amendment' ? 'ContractAmendment' : 'ContractRenewal'}Request`,
      include: [],
      extra: stamp,
      path: `${base}/submit`,
      submitLabel: 'Submit',
      done: `${cap} submitted`,
    };
  if (s === 'Submitted' && can('contract.amend_approve'))
    return {
      title: `Decide ${label}`,
      schema: `Approve${kind === 'amendment' ? 'ContractAmendment' : 'ContractRenewal'}Request`,
      include: ['decision', 'comments'],
      required: ['decision'],
      choices: { decision: ['Approved', 'Rejected'] },
      initial: { decision: 'Approved' },
      extra: { contentFingerprint: r.contentFingerprint, ...stamp },
      path: `${base}/approve`,
      submitLabel: 'Record decision',
      done: 'Decision recorded',
    };
  if (s === 'Approved' && can(activatePerm))
    return {
      title: `Activate ${label}`,
      description: 'Applies it as a new version of the contract.',
      schema: `Activate${kind === 'amendment' ? 'ContractAmendment' : 'ContractRenewal'}Request`,
      include: [],
      extra: stamp,
      path: `${base}/activate`,
      submitLabel: 'Activate',
      done: `${cap} activated`,
    };
  return undefined;
}

const FLOW_LABEL: Record<string, string> = {
  Draft: 'Submit',
  Submitted: 'Approve / reject',
  Approved: 'Activate',
};

/** OP004.02–.09 — contract: lines, status, commercial setup, amendments, renewals, documents, history. */
export function ContractPage() {
  const { id } = useParams({ strict: false });
  const cid = String(id ?? '');
  const can = useComCan();
  const navigate = useNavigate();
  const write = useComWrite();
  const self = comPath('contracts', cid);
  const q = useComGet<Contract>(self, !!cid && can('contract.view'));
  const [tab, setTab] = useState('lines');
  const overview = useComGet<Row>(`${self}/overview`, tab === 'overview');
  const amendments = useComGet<Row[]>(`${self}/amendments`, tab === 'amendments');
  const renewals = useComGet<Row[]>(`${self}/renewals`, tab === 'renewals');
  const documents = useComGet<Row[]>(`${self}/documents`, tab === 'documents');
  const versions = useComGet<Row[]>(`${self}/versions`, tab === 'versions');
  const history = useComGet<Row[]>(`${self}/status-history`, tab === 'history' && can('history.view'));
  const [action, setAction] = useState<ActionSpec>();
  const [dialog, setDialog] = useState<'line' | 'amend' | 'renew'>();
  const [converting, setConverting] = useState<ContractConvertKind>();
  const { principal } = useSession();
  const pe = usePrintExport({
    documents: [{ code: 'CONTRACT', label: 'Contract' }],
    sourceResourceId: q.data?.id,
    sourceLabel: q.data?.contractNumber ?? 'Contract',
  });
  const crumbs = [{ label: 'Customer contracts', to: '/crm/contracts' }];
  if (!can('contract.view'))
    return (
      <div>
        <PageHeader title="Contract" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to view contracts" />
      </div>
    );
  if (q.error)
    return (
      <div>
        <PageHeader title="Contract" crumbs={[...crumbs, { label: 'Contract' }]} />
        <ErrorNote error={q.error} />
      </div>
    );
  const c = q.data;
  if (!c) return <StatusMessage kind="loading" title="Loading contract…" />;
  const stamp = c.concurrencyStamp;
  const draft = c.status === 'Draft';
  const manage = draft && can('contract.manage');
  const contractLineGate = lineGate({
    permitted: can('contract.manage'),
    statusAllows: draft,
    supported: false,
    unsupportedReason:
      "Changing or removing a service on a contract isn't available yet. To correct it before activation, cancel this draft and create the contract again.",
  });
  const moves = (CONTRACT_MOVES[c.status] ?? []).filter((t) => can(contractMovePerm(t)));
  const flow = (rows: Row[] | undefined, kind: 'amendment' | 'renewal', labelKey: string) =>
    (rows ?? []).map((r) => {
      const label = kind === 'amendment' ? String(r[labelKey]) : `renewal to ${day(r.proposedEffectiveTo)}`;
      const spec = flowButton(
        r,
        label,
        comPath('contracts', c.id, `/${kind}s/${encodeURIComponent(String(r.id))}`),
        can,
        kind === 'amendment' ? 'contract.amend' : 'contract.renew',
        kind === 'amendment' ? 'contract.activate' : 'contract.renew',
        kind,
      );
      return { r, label, spec };
    });
  const changeStatus = () =>
    setAction({
      title: 'Change contract status',
      description:
        moves.includes('Active') && draft
          ? 'Activating needs at least one service line; the contract then supplies its prices.'
          : 'The effective date is recorded on the contract.',
      schema: 'ChangeContractStatusRequest',
      include: ['targetStatus', 'effectiveDate', 'reason'],
      required: ['targetStatus'],
      choices: { targetStatus: moves },
      initial: { targetStatus: moves[0], effectiveDate: today() },
      extra: { concurrencyStamp: stamp },
      check: (b) =>
        b.targetStatus === 'Active' && c.lines.length === 0
          ? 'Add at least one service line before activating.'
          : ['Terminated', 'Cancelled', 'Suspended', 'On_Hold'].includes(String(b.targetStatus)) &&
              !String(b.reason ?? '').trim()
            ? 'Give the reason.'
            : undefined,
      path: `${self}/status`,
      submitLabel: 'Change status',
      done: 'Status changed',
    });
  const amend = c.status === 'Active' && can('contract.amend');
  // GAP-A conversions: the server accepts only an Active contract with at least one line.
  const convertible = c.status === 'Active' && c.lines.length > 0;
  const toSalesOrder = convertible && can('sales_order.convert');
  const toJob = convertible && hasPermission(principal, PERM_JOB_CONVERT);
  // One primary workflow action (UX-002-C): status change (activate …) for a draft or when nothing else
  // applies; a new amendment for an active contract. The rules are unchanged.
  const primary: HeaderAction | undefined =
    moves.length && (draft || !amend)
      ? { label: 'Change status', onClick: changeStatus }
      : amend
        ? { label: 'New amendment', onClick: () => setDialog('amend') }
        : undefined;
  // The header's Edit button and a list row's Edit link (UX-006) open the same editor, on the same rule.
  const openEdit = manage
    ? () => void navigate({ to: '/crm/contracts/$id/edit', params: { id: c.id } })
    : undefined;
  return (
    <div className="space-y-5">
      <EditLinkToPage
        allowed={manage}
        open={() => void navigate({ to: '/crm/contracts/$id/edit', params: { id: c.id }, replace: true })}
      />
      <DocumentHeader
        back={{ to: '/crm/contracts', label: 'Customer contracts' }}
        title={`Contract ${c.contractNumber}`}
        status={<StatusBadge s={c.status} />}
        badges={
          <>
            <Badge tone="neutral">Version {c.currentVersionNumber}</Badge>
            <Badge tone="neutral">{span(c.effectiveFrom, c.effectiveTo)}</Badge>
            <UnresolvedVatBadge d={c} />
          </>
        }
        subtitle={`${c.contractName} · ${c.customerName ?? c.customerCode ?? ''}`}
        edit={openEdit ? { label: 'Edit', onClick: openEdit } : undefined}
        print={pe.printButton}
        primary={primary}
        moreBusy={pe.busy}
        more={[
          moves.length > 0 &&
            primary?.label !== 'Change status' && { label: 'Change status', onSelect: changeStatus },
          amend &&
            primary?.label !== 'New amendment' && {
              label: 'New amendment',
              onSelect: () => setDialog('amend'),
            },
          toSalesOrder && { label: 'Create sales order', onSelect: () => setConverting('salesOrder') },
          toJob && { label: 'Create job', onSelect: () => setConverting('job') },
          can('contract.renew') &&
            ['Active', 'Expired'].includes(c.status) && {
              label: 'New renewal',
              onSelect: () => setDialog('renew'),
            },
          manage && {
            label: 'Commercial setup',
            onSelect: () =>
              setAction({
                title: 'Commercial setup',
                description:
                  'Contract type, terms, billing and renewal notice. These settings are not shown back on the contract yet, so fill in every field each time you save.',
                schema: 'ConfigureContractCommercialRequest',
                include: [
                  'contractTypeId',
                  'commercialTermsId',
                  'paymentTermsId',
                  'defaultBillingProfileId',
                  'autoRenew',
                  'renewalNoticeDays',
                  'signedEvidenceReference',
                ],
                initial: { autoRenew: false },
                lookups: {
                  contractTypeId: CONTRACT_TYPE,
                  commercialTermsId: COMMERCIAL_TERMS,
                  paymentTermsId: PAYMENT_TERMS,
                  defaultBillingProfileId: BILLING_PROFILE,
                },
                extra: { ownerUserId: null, divisionId: null, concurrencyStamp: stamp },
                method: 'put',
                path: `${self}/commercial-config`,
                submitLabel: 'Save setup',
                done: 'Commercial setup saved',
              }),
          },
          ...pe.menuItems,
        ]}
      />
      {pe.node}
      <DocumentSummary
        partyLabel="Customer"
        party={c.customerName ?? c.customerCode ?? '—'}
        partyDetail={c.contractName}
        facts={[
          { label: 'Effective', value: span(c.effectiveFrom, c.effectiveTo) },
          {
            label: 'From quotation',
            value: c.sourceQuotationId ? (
              <Link
                to="/crm/quotations/$id"
                params={{ id: c.sourceQuotationId }}
                className="text-brand hover:underline"
              >
                {d(c.sourceQuotationNumber)}
              </Link>
            ) : (
              '—'
            ),
          },
          { label: 'Currency', value: c.currency },
          {
            label: 'Payment terms',
            value: c.paymentTermsDays == null ? '—' : `${c.paymentTermsDays} days`,
          },
          { label: 'Fuel surcharge', value: c.fuelSurchargePct == null ? '—' : `${c.fuelSurchargePct}%` },
          { label: 'Minimum monthly storage charge', value: money(c.minimumMonthlyStorage, c.currency) },
          { label: 'Storage free days', value: d(c.storageFreeDays) },
        ]}
      >
        <dl className="grid gap-4 text-body-s md:grid-cols-3">
          {[
            ['Terms and conditions', c.commercialTerms],
            ['Description', c.contractDescription],
            ['Remarks', c.remarks],
          ].map(([k, v]) => (
            <div key={String(k)}>
              <dt className="text-caption font-medium uppercase tracking-wide text-fg-muted">{String(k)}</dt>
              <dd className="mt-1 whitespace-pre-line">{d(v)}</dd>
            </div>
          ))}
        </dl>
      </DocumentSummary>
      {draft ? (
        <NextStep>
          {c.lines.length === 0
            ? 'Next: add the agreed price for each service, then activate the contract so quotations and orders can use its prices.'
            : 'Next: when the prices are agreed, use Change status to activate the contract.'}
        </NextStep>
      ) : c.status === 'Active' ? (
        <NextStep>
          Active: its prices are used for {c.customerName ?? 'this customer'} until {day(c.effectiveTo)}.
          Change a price with an amendment; extend it with a renewal.
        </NextStep>
      ) : null}
      <Tabs
        label="Contract sections"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'lines', label: 'Services', count: c.lines.length },
          { value: 'overview', label: 'Overview' },
          { value: 'amendments', label: 'Amendments' },
          { value: 'renewals', label: 'Renewals' },
          { value: 'documents', label: 'Documents' },
          { value: 'versions', label: 'Versions' },
          ...(can('history.view') ? [{ value: 'history', label: 'Status history' }] : []),
        ]}
      />
      {tab === 'lines' && manage ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              setAction({
                title: 'Add a service package',
                description: 'Adds each service of the package as a contract line at its package price.',
                schema: 'AddContractPackageRequest',
                include: [
                  'servicePackageId',
                  'quantityMultiplier',
                  'effectiveFrom',
                  'effectiveTo',
                  'remarks',
                ],
                required: ['servicePackageId', 'quantityMultiplier'],
                initial: {
                  quantityMultiplier: 1,
                  effectiveFrom: c.effectiveFrom,
                  effectiveTo: c.effectiveTo,
                },
                lookups: { servicePackageId: PACKAGE },
                extra: {
                  chargingBasis: null,
                  isUsageBased: false,
                  minimumCharge: null,
                  freeDays: null,
                  commitmentQuantity: null,
                  usageLimit: null,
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
            variant={c.lines.length ? 'secondary' : 'primary'}
            icon={<Plus aria-hidden="true" />}
            onClick={() => setDialog('line')}
          >
            Add line
          </Button>
        </div>
      ) : null}
      {tab === 'lines' ? (
        <DataTable
          caption="Services"
          rows={c.lines}
          rowKey={(l) => l.id}
          emptyTitle={draft ? 'No services yet — add the agreed prices' : 'No services'}
          columns={[
            {
              key: 's',
              header: 'Service',
              cell: (l) => (
                <div>
                  <span className="font-medium">{l.description}</span>
                  <span className="block text-caption text-fg-muted">
                    {d(l.serviceCode)} · {d(l.serviceName)}
                  </span>
                  {l.plannedVendorName ? (
                    <span className="block text-caption text-fg-muted">Vendor: {l.plannedVendorName}</span>
                  ) : null}
                </div>
              ),
            },
            { key: 'u', header: 'Unit', cell: (l) => l.unitOfMeasure },
            {
              key: 'p',
              header: 'Agreed price',
              align: 'right',
              cell: (l) => money(l.agreedUnitSellingPrice, l.currency),
            },
            // BE-147: the discount carried from the quotation, read-only.
            ...(c.lines.some((l) => lineDiscountText(l, c.currency))
              ? [
                  {
                    key: 'disc',
                    header: 'Discount',
                    align: 'right' as const,
                    hideOnMobile: true,
                    cell: (l: (typeof c.lines)[number]) => lineDiscountText(l, l.currency) ?? '—',
                  },
                ]
              : []),
            { key: 'q', header: 'Estimated qty', hideOnMobile: true, cell: (l) => d(l.estimatedQuantity) },
            {
              key: 'r',
              header: 'Priced from',
              hideOnMobile: true,
              cell: (l) => words(l.sourceRateType) || '—',
            },
            { key: 'v', header: 'Version', hideOnMobile: true, cell: (l) => String(l.versionNumber) },
            // No contract line update/delete endpoint (API-ISS-027): offered disabled with the reason.
            lineActionsColumn<(typeof c.lines)[number]>({
              n: (l) => c.lines.indexOf(l) + 1,
              name: (l) => l.description,
              edit: () => contractLineGate,
              remove: () => contractLineGate,
            }),
          ]}
        />
      ) : null}
      {tab === 'lines' && hasServerTotals(c) && Number(c.grandTotal) > 0 ? (
        <TotalsPanel rows={serverTotalRows(c)} />
      ) : null}
      {tab === 'lines' && c.costVisible === true && c.lines.length ? <ServerCostPanel d={c} /> : null}
      {tab === 'overview' ? <Overview q={overview} cur={c.currency} /> : null}
      {tab === 'overview' ? <LedgerSummaryPanel scope={{ contractId: cid }} /> : null}
      {tab === 'amendments' ? (
        <DataTable
          caption="Amendments"
          rows={flow(amendments.data, 'amendment', 'amendmentNumber')}
          loading={amendments.isPending}
          rowKey={(x) => String(x.r.id)}
          emptyTitle={
            c.status === 'Active' ? 'No amendments' : 'Amendments start once the contract is active'
          }
          columns={[
            {
              key: 'n',
              header: 'Amendment',
              cell: ({ r }) => (
                <div>
                  <span className="font-medium">{d(r.amendmentNumber)}</span>
                  <span className="block text-caption text-fg-muted">{d(r.affectedScope)}</span>
                </div>
              ),
            },
            { key: 'c', header: 'Change', cell: ({ r }) => describeChange(r.proposedValueJson, c) },
            { key: 'e', header: 'Effective', hideOnMobile: true, cell: ({ r }) => day(r.effectiveDate) },
            { key: 'r', header: 'Reason', hideOnMobile: true, cell: ({ r }) => d(r.reason) },
            { key: 's', header: 'Status', cell: ({ r }) => <StatusBadge s={r.status} /> },
            {
              key: 'x',
              header: 'Next step',
              cell: ({ r, label, spec }) => (
                <div className="flex gap-1">
                  {spec ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`${FLOW_LABEL[String(r.status)]} ${label}`}
                      onClick={() => setAction(spec)}
                    >
                      {FLOW_LABEL[String(r.status)]}
                    </Button>
                  ) : null}
                  {['Draft', 'Submitted'].includes(String(r.status)) && can('contract.amend') ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Edit ${label}`}
                      onClick={() =>
                        setAction({
                          title: `Edit ${label}`,
                          description: 'Saving sends it back to draft; submit it again afterwards.',
                          schema: 'UpdateContractAmendmentRequest',
                          method: 'put',
                          include: ['effectiveDate', 'reason', 'evidenceReference', 'affectedScope'],
                          required: ['effectiveDate', 'reason', 'affectedScope'],
                          initial: { ...r },
                          extra: {
                            previousValueJson: r.previousValueJson ?? null,
                            proposedValueJson: r.proposedValueJson,
                            concurrencyStamp: r.concurrencyStamp,
                          },
                          path: comPath('contracts', c.id, `/amendments/${encodeURIComponent(String(r.id))}`),
                          submitLabel: 'Save',
                          done: 'Amendment saved',
                        })
                      }
                    >
                      Edit
                    </Button>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      ) : null}
      {tab === 'renewals' ? (
        <DataTable
          caption="Renewals"
          rows={flow(renewals.data, 'renewal', '')}
          loading={renewals.isPending}
          rowKey={(x) => String(x.r.id)}
          emptyTitle="No renewals"
          columns={[
            { key: 't', header: 'Type', cell: ({ r }) => d(r.renewalType) },
            {
              key: 'p',
              header: 'New period',
              cell: ({ r }) => span(r.proposedEffectiveFrom, r.proposedEffectiveTo),
            },
            { key: 'c', header: 'Changes', hideOnMobile: true, cell: ({ r }) => describeRenewal(r, c) },
            { key: 'r', header: 'Reason', hideOnMobile: true, cell: ({ r }) => d(r.reason) },
            { key: 's', header: 'Status', cell: ({ r }) => <StatusBadge s={r.status} /> },
            {
              key: 'x',
              header: 'Next step',
              cell: ({ r, label, spec }) =>
                spec ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`${FLOW_LABEL[String(r.status)]} ${label}`}
                    onClick={() => setAction(spec)}
                  >
                    {FLOW_LABEL[String(r.status)]}
                  </Button>
                ) : null,
            },
          ]}
        />
      ) : null}
      {tab === 'documents' ? (
        <div className="space-y-3">
          {can('contract.document_manage') ? (
            <Button
              variant="secondary"
              onClick={() =>
                setAction({
                  title: 'Add a document',
                  description:
                    'Record the signed contract, an amendment letter or another supporting document.',
                  schema: 'AddContractDocumentRequest',
                  include: [
                    'documentTypeId',
                    'documentNumber',
                    'issueDate',
                    'expiryDate',
                    'fileReference',
                    'isConfidential',
                    'remarks',
                  ],
                  required: ['documentTypeId'],
                  initial: { isConfidential: false },
                  lookups: { documentTypeId: DOCUMENT_TYPE },
                  extra: {
                    contractVersionNumber: null,
                    amendmentId: null,
                    renewalId: null,
                    verificationStatus: null,
                  },
                  path: `${self}/documents`,
                  submitLabel: 'Add document',
                  done: 'Document added',
                })
              }
            >
              Add document
            </Button>
          ) : null}
          <DataTable
            caption="Documents"
            rows={documents.data ?? []}
            loading={documents.isPending}
            rowKey={(r) => String(r.id)}
            emptyTitle="No documents"
            columns={[
              {
                key: 'n',
                header: 'Document',
                cell: (r) => (
                  <div>
                    <span className="font-medium">{d(r.documentNumber)}</span>
                    <span className="block text-caption text-fg-muted">
                      Version {d(r.version)} · contract v{d(r.contractVersionNumber)}
                      {r.isConfidential ? ' · confidential' : ''}
                    </span>
                  </div>
                ),
              },
              { key: 'i', header: 'Issued', hideOnMobile: true, cell: (r) => day(r.issueDate) },
              { key: 'e', header: 'Expires', hideOnMobile: true, cell: (r) => day(r.expiryDate) },
              { key: 'f', header: 'File', hideOnMobile: true, cell: (r) => d(r.fileReference) },
              { key: 's', header: 'Status', cell: (r) => <StatusBadge s={r.verificationStatus} /> },
              {
                key: 'x',
                header: 'Next step',
                cell: (r) =>
                  can('contract.document_verify') &&
                  !['Verified', 'Rejected'].includes(String(r.verificationStatus)) ? (
                    <DecisionButton
                      kind="verify"
                      label={`Verify ${d(r.documentNumber)}`}
                      onClick={() =>
                        setAction({
                          title: `Verify ${d(r.documentNumber)}`,
                          schema: 'VerifyContractDocumentRequest',
                          include: ['decision', 'remarks'],
                          required: ['decision'],
                          choices: { decision: ['Verified', 'Rejected'] },
                          initial: { decision: 'Verified' },
                          extra: { concurrencyStamp: r.concurrencyStamp },
                          path: comPath(
                            'contracts',
                            c.id,
                            `/documents/${encodeURIComponent(String(r.id))}/verify`,
                          ),
                          submitLabel: 'Record',
                          done: 'Document checked',
                        })
                      }
                    />
                  ) : null,
              },
            ]}
          />
        </div>
      ) : null}
      {tab === 'versions' ? (
        <DataTable
          caption="Versions"
          rows={versions.data ?? []}
          loading={versions.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No versions yet"
          columns={[
            { key: 'v', header: 'Version', cell: (r) => String(r.versionNumber) },
            { key: 's', header: 'Status', cell: (r) => <StatusBadge s={r.status} /> },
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
            { key: 'e', header: 'Effective', cell: (r) => day(r.effectiveDate) },
            { key: 'r', header: 'Reason', cell: (r) => d(r.reason) },
            { key: 'w', header: 'When', cell: (r) => dt(r.createdAtUtc) },
          ]}
        />
      ) : null}
      {dialog === 'line' ? (
        <PricedLineDialog
          customerId={c.customerId}
          currency={c.currency}
          effectiveDate={c.effectiveFrom}
          manual={can('quotation.manual_price')}
          rateLookup={rateLookupTypes(principal).includes('Selling')}
          later={false}
          onClose={() => setDialog(undefined)}
          write={write}
          submit={(l) => ({
            method: 'post',
            path: `${self}/lines`,
            body: {
              serviceId: l.serviceId,
              description: l.description,
              unitOfMeasure: l.unitOfMeasure,
              currency: c.currency,
              agreedUnitSellingPrice: l.pricing.unitSellingPrice,
              estimatedQuantity: l.quantity,
              sourceRateType: l.pricing.rateSourceType,
              sourceRateCardId: l.pricing.rateCardId,
              sourceRateLineId: l.pricing.rateLineId,
              sourceRateVersion: l.pricing.rateVersion,
              manualPriceReason: l.pricing.manualPriceReason,
              remarks: null,
              concurrencyStamp: stamp,
            },
          })}
        />
      ) : null}
      {dialog === 'amend' ? <AmendmentDialog c={c} onClose={() => setDialog(undefined)} /> : null}
      {dialog === 'renew' ? <RenewalDialog c={c} onClose={() => setDialog(undefined)} /> : null}
      {converting ? (
        <ContractConvertDialog contract={c} kind={converting} onClose={() => setConverting(undefined)} />
      ) : null}
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}

const parse = (v: unknown): Row | Row[] | null => {
  try {
    return typeof v === 'string' && v ? (JSON.parse(v) as Row | Row[]) : null;
  } catch {
    return null;
  }
};
const serviceName = (c: Contract, sid: unknown) =>
  c.lines.find((l) => l.serviceId === sid)?.description ?? 'Service';

function describeChange(json: unknown, c: Contract) {
  const v = parse(json);
  if (!v || Array.isArray(v)) return '—';
  if (v.serviceId) return `${serviceName(c, v.serviceId)} → ${money(v.agreedUnitSellingPrice, c.currency)}`;
  if (v.commercialTerms) return `Terms: ${String(v.commercialTerms)}`;
  return '—';
}

function describeRenewal(r: Row, c: Contract) {
  const rates = parse(r.proposedRatesJson);
  const terms = parse(r.proposedTermsJson);
  const parts: string[] = [];
  if (Array.isArray(rates))
    parts.push(
      ...rates.map((x) => `${serviceName(c, x.serviceId)} → ${money(x.agreedUnitSellingPrice, c.currency)}`),
    );
  if (terms && !Array.isArray(terms)) {
    if (terms.commercialTerms) parts.push(`Terms: ${String(terms.commercialTerms)}`);
    if (terms.paymentTermsDays != null) parts.push(`${String(terms.paymentTermsDays)} days to pay`);
  }
  return parts.join(' · ') || 'Same prices and terms';
}

function Overview({ q, cur }: { q: ReturnType<typeof useComGet<Row>>; cur: string }) {
  if (q.error) return <ErrorNote error={q.error} />;
  const o = q.data;
  if (!o) return <StatusMessage kind="loading" title="Loading overview…" />;
  const projects = (o.linkedProjects as Row[] | undefined) ?? [];
  return (
    <div className="space-y-3">
      <Card>
        <CardBody>
          <DescriptionList
            columns={3}
            items={[
              { label: 'Services', value: d(o.serviceLineCount) },
              { label: 'Active rates', value: d(o.activeRateCount) },
              {
                label: 'Amendments',
                value: `${d(o.amendmentCount)} (${d(o.pendingAmendmentCount)} pending)`,
              },
              { label: 'Renewals', value: d(o.renewalCount) },
              { label: 'Documents', value: `${d(o.documentCount)} (${d(o.verifiedDocumentCount)} verified)` },
              { label: 'Jobs', value: `${d(o.linkedJobCount)} (${d(o.completedJobCount)} completed)` },
              { label: 'Expired', value: o.isExpired ? 'Yes' : 'No' },
            ]}
          />
          {o.availabilityNote ? (
            <p role="note" className="mt-3 text-body-s text-fg-muted">
              {String(o.availabilityNote)}
            </p>
          ) : null}
        </CardBody>
      </Card>
      <DataTable
        caption="Linked projects"
        rows={projects}
        rowKey={(r) => String(r.id)}
        emptyTitle="No projects linked to this contract"
        columns={[
          {
            key: 'p',
            header: 'Project',
            cell: (r) => (
              <Link to="/crm/projects/$id" params={{ id: String(r.id) }} className="text-link">
                {d(r.projectCode)} · {d(r.projectName)}
              </Link>
            ),
          },
          { key: 's', header: 'Status', cell: (r) => <StatusBadge s={r.status} /> },
          {
            key: 'r',
            header: 'Estimated revenue',
            align: 'right',
            cell: (r) => money(r.estimatedRevenue, r.currency ?? cur),
          },
        ]}
      />
    </div>
  );
}

/** POST /contracts/{id}/amendments (CEE:290; CES:1687-1720): rate change or terms change (CES:2001-2135). */
function AmendmentDialog({ c, onClose }: { c: Contract; onClose: () => void }) {
  const write = useComWrite();
  const toast = useToast();
  const [kind, setKind] = useState<'rate' | 'terms'>('rate');
  const [f, setF] = useState<Record<string, string>>({ effectiveDate: today() });
  const [problem, setProblem] = useState<string>();
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const v = (k: string) => f[k] ?? '';
  const line = c.lines.find((l) => l.id === v('lineId'));
  return (
    <Dialog
      open
      onClose={() => {
        write.reset();
        onClose();
      }}
      title="New amendment"
      description="Changes an active contract after approval. It is saved as a draft to submit."
      size="lg"
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setProblem(undefined);
          if (!v('amendmentTypeId')) return setProblem('Choose the amendment type.');
          let proposed: Row;
          let previous: Row;
          let scope: string;
          if (kind === 'rate') {
            if (!line) return setProblem('Choose the service.');
            if (v('price').trim() === '' || !(Number(v('price')) >= 0))
              return setProblem('Enter the new price.');
            proposed = {
              serviceId: line.serviceId,
              agreedUnitSellingPrice: Number(v('price')),
              currency: line.currency,
              unitOfMeasure: line.unitOfMeasure,
            };
            previous = { serviceId: line.serviceId, agreedUnitSellingPrice: line.agreedUnitSellingPrice };
            scope = `Rate: ${line.description}`;
          } else {
            if (!v('terms').trim()) return setProblem('Enter the new terms.');
            proposed = { commercialTerms: v('terms').trim() };
            previous = { commercialTerms: c.commercialTerms };
            scope = 'Terms';
          }
          if (!v('effectiveDate')) return setProblem('Enter the effective date.');
          if (!v('reason').trim()) return setProblem('Give the reason.');
          mutateNumbered(
            write,
            'CTA',
            (n) => ({
              method: 'post',
              path: comPath('contracts', c.id, '/amendments'),
              body: {
                amendmentNumber: n,
                amendmentTypeId: v('amendmentTypeId'),
                affectedScope: scope,
                previousValueJson: JSON.stringify(previous),
                proposedValueJson: JSON.stringify(proposed),
                effectiveDate: v('effectiveDate'),
                reason: v('reason').trim(),
                evidenceReference: v('evidence').trim() || null,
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
            options={[
              { value: 'rate', label: 'A service price' },
              { value: 'terms', label: 'The contract terms' },
            ]}
            value={kind}
            onChange={(x) => setKind(x as 'rate' | 'terms')}
          />
          <AutoNumberField label="Amendment number" />
          <LookupPick
            label="Amendment type"
            spec={AMENDMENT_TYPE}
            required
            value={v('amendmentTypeId')}
            onChange={set('amendmentTypeId')}
          />
          {kind === 'rate' ? (
            <>
              <PickField
                label="Service"
                required
                options={c.lines.map((l) => ({
                  value: l.id,
                  label: `${l.description} · ${money(l.agreedUnitSellingPrice, l.currency)} per ${l.unitOfMeasure}`,
                }))}
                value={v('lineId')}
                onChange={set('lineId')}
              />
              <TextField
                label={`New price (${c.currency})`}
                required
                inputMode="decimal"
                value={v('price')}
                onChange={(e) => set('price')(e.target.value)}
                hint={line ? `Now ${money(line.agreedUnitSellingPrice, line.currency)}` : undefined}
              />
            </>
          ) : (
            <div className="sm:col-span-2">
              <TextField
                label="New terms"
                required
                value={v('terms')}
                onChange={(e) => set('terms')(e.target.value)}
                hint={c.commercialTerms ? `Now: ${c.commercialTerms}` : undefined}
              />
            </div>
          )}
          <TextField
            label="Effective from"
            type="date"
            required
            value={v('effectiveDate')}
            onChange={(e) => set('effectiveDate')(e.target.value)}
          />
          <TextField
            label="Reason"
            required
            value={v('reason')}
            onChange={(e) => set('reason')(e.target.value)}
          />
          <TextField
            label="Evidence reference"
            value={v('evidence')}
            onChange={(e) => set('evidence')(e.target.value)}
            hint="Required by some amendment types: customer letter, signed change form…"
          />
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

/** POST /contracts/{id}/renewals (CEE:382; CES:2224-2246); rates array and terms object (CES:2486-2538). */
function RenewalDialog({ c, onClose }: { c: Contract; onClose: () => void }) {
  const write = useComWrite();
  const toast = useToast();
  const from = addDays(c.effectiveTo, 1);
  const [f, setF] = useState<Record<string, string>>({
    renewalType: 'Renewal',
    from,
    to: addDays(from, 364),
  });
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string>();
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const v = (k: string) => f[k] ?? '';
  return (
    <Dialog
      open
      onClose={() => {
        write.reset();
        onClose();
      }}
      title="New renewal"
      description="Extends the contract to a new period, optionally with new prices or terms. It is saved as a draft to submit."
      size="lg"
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setProblem(undefined);
          if (!v('from') || !v('to')) return setProblem('Enter the new period.');
          if (v('to') < v('from')) return setProblem('The new end date is before the new start date.');
          if (!v('reason').trim()) return setProblem('Give the reason.');
          const rates: Row[] = [];
          for (const l of c.lines) {
            const p = (prices[l.id] ?? '').trim();
            if (!p) continue;
            if (!(Number(p) >= 0)) return setProblem(`${l.description}: enter a valid price.`);
            rates.push({ serviceId: l.serviceId, agreedUnitSellingPrice: Number(p) });
          }
          const terms: Row = {};
          if (v('terms').trim()) terms.commercialTerms = v('terms').trim();
          if (v('payDays').trim()) {
            if (!(Number(v('payDays')) >= 0)) return setProblem('Enter valid payment days.');
            terms.paymentTermsDays = Number(v('payDays'));
          }
          write.mutate(
            {
              method: 'post',
              path: comPath('contracts', c.id, '/renewals'),
              body: {
                renewalType: v('renewalType'),
                proposedEffectiveFrom: v('from'),
                proposedEffectiveTo: v('to'),
                proposedRatesJson: rates.length ? JSON.stringify(rates) : null,
                proposedTermsJson: Object.keys(terms).length ? JSON.stringify(terms) : null,
                noticeDate: v('notice') || null,
                reason: v('reason').trim(),
                customerEvidenceReference: v('evidence').trim() || null,
              },
            },
            {
              onSuccess: () => {
                toast({ title: 'Renewal saved as draft' });
                onClose();
              },
            },
          );
        }}
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <PickField
            label="Renewal type"
            required
            options={RENEWAL_TYPES.map((t) => ({ value: t, label: t }))}
            value={v('renewalType')}
            onChange={set('renewalType')}
            hint={
              v('renewalType') === 'Extension' ? 'Must start the day after the contract ends.' : undefined
            }
          />
          <TextField
            label="New start"
            type="date"
            required
            value={v('from')}
            onChange={(e) => set('from')(e.target.value)}
          />
          <TextField
            label="New end"
            type="date"
            required
            value={v('to')}
            onChange={(e) => set('to')(e.target.value)}
          />
        </div>
        <DataTable
          caption="New prices (leave blank to keep)"
          rows={c.lines}
          rowKey={(l) => l.id}
          emptyTitle="No services on this contract"
          columns={[
            { key: 's', header: 'Service', cell: (l) => l.description },
            {
              key: 'n',
              header: 'Now',
              align: 'right',
              cell: (l) => money(l.agreedUnitSellingPrice, l.currency),
            },
            {
              key: 'p',
              header: 'New price',
              cell: (l) => (
                <input
                  aria-label={`New price ${l.description}`}
                  className="h-9 w-28 rounded-lg border border-border bg-surface px-2"
                  inputMode="decimal"
                  value={prices[l.id] ?? ''}
                  onChange={(e) => setPrices((x) => ({ ...x, [l.id]: e.target.value }))}
                />
              ),
            },
          ]}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="New terms"
            value={v('terms')}
            onChange={(e) => set('terms')(e.target.value)}
            hint="Leave blank to keep the current terms."
          />
          <TextField
            label="New payment days"
            inputMode="numeric"
            value={v('payDays')}
            onChange={(e) => set('payDays')(e.target.value)}
            hint={c.paymentTermsDays == null ? undefined : `Now ${c.paymentTermsDays} days`}
          />
          <TextField
            label="Notice date"
            type="date"
            value={v('notice')}
            onChange={(e) => set('notice')(e.target.value)}
          />
          <TextField
            label="Reason"
            required
            value={v('reason')}
            onChange={(e) => set('reason')(e.target.value)}
          />
          <TextField
            label="Customer evidence"
            value={v('evidence')}
            onChange={(e) => set('evidence')(e.target.value)}
          />
        </div>
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={write.isPending}>
            {write.isPending ? 'Saving…' : 'Save renewal'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
