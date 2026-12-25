import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Badge, type Tone } from '@/shared/ui/Badge';
import { formatDate } from '@/shared/utils/format';
import { Button } from '@/shared/ui/Button';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { ListPage, MobileMeta, numberLinkClass, statusViews } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { useSession } from '@/shared/auth/session';
import { ErrorNote } from '@/features/master-data/master-ui';
import type { LookupSpec } from '@/features/master-data/registry';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { Loadable, Section, d, dt } from '@/features/ops-shared/ops-ui';
import { FIN, aed, useFinCan, useFinGet, useFinWrite, words } from './finance-api';
import { right, useNames } from './finance-ui';
import { DocForm, type LineChange } from './DocForms';
import { lineActionsColumn } from '@/shared/ui/LineItems';
import { lineGate, withMinimum } from '@/shared/ui/line-items';
import {
  KINDS,
  docNo,
  finDocPrint,
  isKind,
  normalise,
  type DocDetail,
  type DocKind,
  type FinDoc,
  type FinLine,
  type KindSpec,
  type Preview,
} from './docs-api';
import { usePrintExport } from '@/features/documents/PrintButton';
import { DocumentHeader, DocumentSummary } from '@/shared/ui/DocumentHeader';
import { TotalsPanel } from '@/shared/ui/DocumentForm';
import { usePrintRowAction } from '@/features/ops-shared/row-print';
import { actionsColumn } from '@/shared/ui/RowActions';
import { EDIT_SEARCH, OpenEditorFromLink } from '@/shared/ui/edit-link';
import { CN_PERM, CreditNoteForm } from './CreditNotePages';
import { extrasReadback } from './invoice-extras';
import { ProFormaForm } from './ProFormaPages';
import { GAP_PERM } from './gap-b-api';

/** Credit notes share the sales invoice register (SalesInvoiceService list) but open on their own page. */
const isCreditNote = (x: FinDoc) => x.documentType === 'CustomerCreditNote';

const PAGE = 25;
const STATUSES = [
  'Draft',
  'Submitted',
  'UnderReview',
  'Approved',
  'Rejected',
  'Posted',
  'Reversed',
  'Cancelled',
];
const TONE: Record<string, Tone> = {
  Draft: 'neutral',
  Submitted: 'info',
  UnderReview: 'info',
  Approved: 'success',
  Rejected: 'danger',
  Posted: 'brand',
  Reversed: 'warning',
  Cancelled: 'neutral',
};
const Status = ({ s }: { s: unknown }) => <Badge tone={TONE[String(s)] ?? 'neutral'}>{words(s)}</Badge>;

/** Search field per type (FE:613, FE:243, CSE:58, VSE:74, GLE:239). */
const NUMBER_PARAM: Record<DocKind, string> = {
  'sales-invoices': 'internalDocumentNumber',
  'purchase-invoices': 'internalDocumentNumber',
  receipts: 'receiptNumber',
  'vendor-payments': 'paymentNumber',
  'journal-vouchers': 'search',
};
const PARTY: Record<'customer' | 'vendor', LookupSpec> = {
  customer: { resource: 'customers', value: 'id' },
  vendor: { resource: 'vendors', value: 'id' },
};

const qs = (o: Record<string, string>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v.trim()) p.set(k, v.trim());
  return p.toString();
};

function useKind(): KindSpec | undefined {
  const { kind } = useParams({ strict: false });
  return isKind(kind) ? KINDS[kind] : undefined;
}

const crumbs = [{ label: 'Finance workbench', to: '/finance' }];

function Denied({ title }: { title: string }) {
  return (
    <div>
      <PageHeader title={title} crumbs={crumbs} />
      <StatusMessage
        kind="denied"
        title="Access denied"
        description="You do not have permission to view these documents."
      />
    </div>
  );
}

/** Register of one document type, with filters and "new". */
export function DocsListPage() {
  const k = useKind();
  const can = useFinCan();
  const navigate = useNavigate();
  const [f, setF] = useState({ party: '', number: '', documentStatus: '', fromDate: '', toDate: '' });
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [proForma, setProForma] = useState(false);
  const toast = useToast();
  const allowed = !!k && can(k.perm.view);
  const partyName = useNames(k?.party === 'vendor' ? 'vendors' : 'customers', allowed && !!k?.party);
  const params = k
    ? {
        ...(k.party ? { [k.party === 'customer' ? 'customerId' : 'vendorId']: f.party } : {}),
        [NUMBER_PARAM[k.kind]]: f.number,
        documentStatus: f.documentStatus,
        ...(k.kind === 'purchase-invoices' ? {} : { fromDate: f.fromDate, toDate: f.toDate }),
        page: String(page),
        pageSize: String(PAGE),
      }
    : {};
  const badDates = !!(f.fromDate && f.toDate && f.toDate < f.fromDate);
  const q = useFinGet<{ items: FinDoc[]; totalCount: number }>(
    `${k?.path ?? FIN}?${qs(params)}`,
    allowed && !badDates,
  );
  const printAction = usePrintRowAction<FinDoc>(
    (x) => finDocPrint(k?.kind, x).documents[0]?.code,
    (x) => finDocPrint(k?.kind, x).sourceId ?? '',
    (x) => docNo(x),
  );
  if (!k) return <Denied title="Documents" />;
  if (!allowed) return <Denied title={k.title} />;
  const set = (key: keyof typeof f) => (v: string) => {
    setPage(1);
    setF((o) => ({ ...o, [key]: v }));
  };
  const open = (id: string) => void navigate({ to: '/finance/docs/$kind/$id', params: { kind: k.kind, id } });
  const openRow = (x: FinDoc) =>
    isCreditNote(x) ? void navigate({ to: '/finance/credit-notes/$id', params: { id: x.id } }) : open(x.id);
  const partyLabel = k.party === 'customer' ? 'Customer' : 'Vendor';
  const partyOf = (x: FinDoc) => partyName(k.party === 'customer' ? x.customerId : x.vendorId);
  const ref = (x: FinDoc) =>
    k.kind === 'purchase-invoices'
      ? d(x.supplierExternalInvoiceRef)
      : x.internalDocumentNumber && x.draftReference !== x.internalDocumentNumber
        ? x.draftReference
        : '—';
  const dated = k.kind !== 'purchase-invoices';
  const filterCount = [f.party, dated ? f.fromDate : '', dated ? f.toDate : ''].filter(Boolean).length;
  return (
    <>
      <ListPage
        title={k.title}
        crumbs={crumbs}
        description="Prepare, submit and approve. Approval does not post to the ledger: posting is done by the accounts team after sign-off."
        views={statusViews(k.title, STATUSES, (s) => words(s))}
        view={f.documentStatus}
        onView={set('documentStatus')}
        newLabel={`New ${k.one.toLowerCase()}`}
        onNew={can(k.perm.create) ? () => setCreating(true) : undefined}
        actions={
          k.kind === 'sales-invoices' && can(GAP_PERM.proFormaManage) ? (
            <Button variant="secondary" onClick={() => setProForma(true)}>
              New pro-forma
            </Button>
          ) : undefined
        }
        search={f.number}
        onSearch={set('number')}
        searchPlaceholder={k.kind === 'journal-vouchers' ? 'Number or narration…' : 'Document number…'}
        filterCount={filterCount}
        onClearFilters={() => {
          setPage(1);
          setF((o) => ({ ...o, party: '', fromDate: '', toDate: '' }));
        }}
        filters={
          k.party || dated ? (
            <>
              {k.party ? (
                <LookupPick
                  label={partyLabel}
                  spec={PARTY[k.party]}
                  value={f.party}
                  onChange={set('party')}
                  allLabel={k.party === 'customer' ? 'All customers' : 'All vendors'}
                />
              ) : null}
              {dated ? (
                <div className="grid grid-cols-2 gap-3">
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
                    error={badDates ? 'The end date is before the start date.' : undefined}
                  />
                </div>
              ) : null}
            </>
          ) : undefined
        }
      >
        {badDates ? (
          <StatusMessage
            kind="error"
            title="Check the dates"
            description="The end date is before the start date."
          />
        ) : null}
        <DataTable
          caption={k.title}
          rows={badDates ? [] : q.data?.items}
          loading={q.isPending && !badDates}
          error={q.error}
          rowKey={(x) => x.id}
          onRowClick={openRow}
          emptyTitle={`No ${k.title.toLowerCase()} found`}
          emptyDescription={`${k.title} you prepare appear here, newest first.`}
          columns={[
            {
              key: 'date',
              header: 'Date',
              hideOnMobile: true,
              cell: (x) => <span className="whitespace-nowrap">{formatDate(x.accountingDate)}</span>,
            },
            {
              key: 'no',
              header: 'Number',
              cell: (x) => (
                <div>
                  {isCreditNote(x) ? (
                    <>
                      <Link to="/finance/credit-notes/$id" params={{ id: x.id }} className={numberLinkClass}>
                        {docNo(x)}
                      </Link>{' '}
                      <Badge tone="warning">Credit note</Badge>
                    </>
                  ) : (
                    <Link
                      to="/finance/docs/$kind/$id"
                      params={{ kind: k.kind, id: x.id }}
                      className={numberLinkClass}
                    >
                      {docNo(x)}
                    </Link>
                  )}
                  <MobileMeta>
                    {k.party ? `${partyOf(x)} · ` : ''}
                    {formatDate(x.accountingDate)}
                  </MobileMeta>
                </div>
              ),
            },
            {
              key: 'ref',
              header: k.kind === 'purchase-invoices' ? 'Vendor invoice no.' : 'Reference',
              hideOnMobile: true,
              cell: ref,
            },
            ...(k.party
              ? [{ key: 'party', header: partyLabel, hideOnMobile: true, cell: (x: FinDoc) => partyOf(x) }]
              : []),
            { key: 'st', header: 'Status', hideOnMobile: true, cell: (x) => <Status s={x.documentStatus} /> },
            { key: 'post', header: 'Posting', cell: (x) => words(x.postingStatus), hideOnMobile: true },
            {
              key: 'gross',
              header: 'Amount',
              align: right,
              cell: (x) => (
                <>
                  <span className="whitespace-nowrap">
                    {x.transactionCurrencyCode} {aed(x.grossAmount)}
                  </span>
                  <MobileMeta>
                    <Status s={x.documentStatus} />
                  </MobileMeta>
                </>
              ),
            },
            actionsColumn<FinDoc>(
              (x) => docNo(x),
              (x) => [
                isCreditNote(x)
                  ? { kind: 'open', to: '/finance/credit-notes/$id', params: { id: x.id } }
                  : { kind: 'open', to: '/finance/docs/$kind/$id', params: { kind: k.kind, id: x.id } },
                // Same status and permission rule as the detail page's Edit (the detail also honours the
                // server's permittedActions before it opens the editor).
                !isCreditNote(x) &&
                  k.from.edit.includes(x.documentStatus) &&
                  can(k.perm.edit) && {
                    kind: 'edit',
                    to: '/finance/docs/$kind/$id',
                    params: { kind: k.kind, id: x.id },
                    search: EDIT_SEARCH,
                  },
                isCreditNote(x) ? false : printAction(x),
              ],
            ),
          ]}
          footer={
            q.data && q.data.totalCount > PAGE ? (
              <Pagination page={page} pageSize={PAGE} total={q.data.totalCount} onPageChange={setPage} />
            ) : null
          }
        />
      </ListPage>
      {proForma ? <ProFormaForm open={proForma} onClose={() => setProForma(false)} /> : null}
      {creating ? (
        <DocForm
          kind={k.kind}
          open={creating}
          onClose={() => setCreating(false)}
          onDone={(id, outcome) => {
            setCreating(false);
            if (outcome === 'submitted') toast({ title: 'Saved and submitted for approval' });
            if (outcome === 'not-submitted')
              toast({ title: 'Saved as draft, but it could not be submitted. Open it to see why.' });
            if (id) open(id);
          }}
        />
      ) : null}
    </>
  );
}

type Act = 'submit' | 'approve' | 'cancel';
const ACT_LABEL: Record<Act, string> = {
  submit: 'Submit for approval',
  approve: 'Approve',
  cancel: 'Cancel document',
};

/** One document: header, lines, funding, approvals, and the workflow actions up to approval. */
export function DocPage() {
  const k = useKind();
  const { id } = useParams({ strict: false });
  const can = useFinCan();
  const toast = useToast();
  const { principal } = useSession();
  const allowed = !!k && can(k.perm.view);
  const q = useFinGet<Record<string, unknown>>(
    `${k?.path ?? FIN}/${encodeURIComponent(String(id ?? ''))}`,
    allowed,
  );
  const w = useFinWrite();
  const [act, setAct] = useState<Act>();
  const [reason, setReason] = useState('');
  const [editing, setEditing] = useState(false);
  const [lineChange, setLineChange] = useState<LineChange>();
  const [preview, setPreview] = useState<Preview>();
  const [crediting, setCrediting] = useState(false);
  const navigate = useNavigate();
  const pv = useFinWrite();
  const party = useNames(k?.party === 'vendor' ? 'vendors' : 'customers', allowed && !!k?.party);
  const names = {
    service: useNames('services', allowed && k?.kind !== 'journal-vouchers'),
    centre: useNames('cost-centres', allowed),
    method: useNames('payment-methods', allowed && (k?.kind === 'receipts' || k?.kind === 'vendor-payments')),
    bank: useNames(
      'company-bank-accounts',
      allowed && (k?.kind === 'receipts' || k?.kind === 'vendor-payments'),
    ),
  };
  const accounts = useFinGet<{ id: string; accountCode: string; name: string }[]>(
    `${FIN}/chart-of-accounts`,
    allowed && can('finance.invoice.view'),
  );
  const partyKey = k?.party === 'customer' ? 'ar' : 'ap';
  const settles = k?.kind === 'receipts' || k?.kind === 'vendor-payments';
  const head = (q.data?.document ?? q.data?.header) as FinDoc | undefined;
  const partyId = (k?.party === 'customer' ? head?.customerId : head?.vendorId) ?? '';
  const items = useFinGet<{ id: string; internalDocumentNumber: string; remainingAmount: number }[]>(
    `${FIN}/${partyKey}/open-items?${partyKey === 'ar' ? 'customerId' : 'vendorId'}=${encodeURIComponent(partyId)}`,
    allowed && settles && !!partyId && can(partyKey === 'ar' ? 'finance.ar.view' : 'finance.ap.view'),
  );
  const item = (oid: unknown) => items.data?.find((x) => x.id === oid)?.internalDocumentNumber ?? d(oid);
  const printDoc = q.data && k ? normalise(q.data).document : undefined;
  const printSpec = printDoc && k ? finDocPrint(k.kind, printDoc) : undefined;
  const pe = usePrintExport({
    documents: printSpec?.documents,
    sourceResourceId: printSpec?.sourceId,
    sourceLabel: printDoc ? docNo(printDoc) : (k?.one ?? 'Document'),
  });
  const acc = (gid: unknown) => {
    const a = accounts.data?.find((x) => x.id === gid);
    return a ? `${a.accountCode} · ${a.name}` : d(gid);
  };
  if (!k) return <Denied title="Document" />;
  if (!allowed) return <Denied title={k.one} />;
  return (
    <div className="space-y-5">
      <Loadable q={q}>
        {(raw) => {
          const det: DocDetail = normalise(raw);
          const doc = det.document;
          const st = doc.documentStatus;
          const mine =
            !!principal && (doc as { createdByUserId?: string }).createdByUserId === principal.userId;
          const permitted = (a: string) =>
            !det.permittedActions || det.permittedActions.some((x) => x.toLowerCase() === a);
          const may = (a: Act | 'edit') => k.from[a].includes(st) && can(k.perm[a]) && permitted(a);
          const sodBlocked = k.sod && mine;
          const run = (a: Act) => {
            if (a === 'cancel' && k.cancelReason && !reason.trim()) return;
            w.mutate(
              {
                method: 'post',
                path: `${k.path}/${encodeURIComponent(doc.id)}/${a}`,
                body: { concurrencyStamp: doc.concurrencyStamp, reason: reason.trim() || null },
              },
              {
                onSuccess: () => {
                  toast({
                    title:
                      a === 'submit' ? 'Submitted for approval' : a === 'approve' ? 'Approved' : 'Cancelled',
                  });
                  setAct(undefined);
                  setReason('');
                },
              },
            );
          };
          const showPreview = () =>
            pv.mutate(
              { method: 'post', path: `${k.path}/${encodeURIComponent(doc.id)}/posting-preview` },
              { onSuccess: (r) => setPreview((r ?? {}) as Preview) },
            );
          const settlement = k.kind === 'receipts' || k.kind === 'vendor-payments';
          const allocLines = det.lines.filter((l) =>
            k.kind === 'receipts' ? l.classification === 'ReceiptAllocation' : l.description === 'AP_ALLOC',
          );
          const plainLines = settlement ? det.lines.filter((l) => !allocLines.includes(l)) : det.lines;
          // Line pencil / bin on drafts: the change is sent as the full line set through the draft
          // update (PUT) the Edit button uses. Never post or reverse (FIN-001).
          const lineEditGate = lineGate({
            permitted: can(k.perm.edit) && permitted('edit'),
            statusAllows: st === 'Draft' && k.from.edit.includes(st),
          });
          const vendorRef =
            k.kind === 'purchase-invoices' && doc.supplierExternalInvoiceRef
              ? String(doc.supplierExternalInvoiceRef)
              : undefined;
          const minLines = k.kind === 'journal-vouchers' ? 2 : 1;
          const lineCol = lineActionsColumn<FinLine>({
            n: (l) => det.lines.indexOf(l) + 1,
            name: (l) => l.description || (k.kind === 'journal-vouchers' ? acc(l.glAccountId) : 'line'),
            edit: () => lineEditGate,
            remove: () =>
              withMinimum(
                lineEditGate,
                det.lines.length,
                minLines,
                k.kind === 'journal-vouchers'
                  ? 'A journal needs at least two lines. Add another line first, or edit this one.'
                  : 'A draft needs at least one line. Add another line first, or edit this one.',
              ),
            onEdit: (l) => setLineChange({ mode: 'edit', index: det.lines.indexOf(l) }),
            onRemove: (l) => setLineChange({ mode: 'remove', index: det.lines.indexOf(l) }),
          });
          return (
            <>
              <OpenEditorFromLink onOpen={may('edit') ? () => setEditing(true) : undefined} />
              <DocumentHeader
                back={{ to: `/finance/docs/${k.kind}`, label: k.title }}
                // FE-07: a bill is known by the vendor's own invoice number; ours stays in the subtitle.
                title={`${k.one} ${vendorRef ?? docNo(doc)}`}
                status={<Status s={st} />}
                subtitle={
                  vendorRef
                    ? `${party(doc.vendorId)} · Our reference ${docNo(doc)}`
                    : k.party
                      ? party(k.party === 'customer' ? doc.customerId : doc.vendorId)
                      : undefined
                }
                edit={may('edit') ? { label: 'Edit', onClick: () => setEditing(true) } : undefined}
                print={pe.printButton}
                primary={
                  may('submit')
                    ? { label: 'Submit', onClick: () => setAct('submit') }
                    : may('approve') && !sodBlocked
                      ? { label: 'Approve', onClick: () => setAct('approve') }
                      : undefined
                }
                moreBusy={pe.busy || pv.isPending}
                more={[
                  may('submit') &&
                    may('approve') &&
                    !sodBlocked && { label: 'Approve', onSelect: () => setAct('approve') },
                  st !== 'Cancelled' &&
                    st !== 'Reversed' && { label: 'Posting preview', onSelect: showPreview },
                  k.kind === 'sales-invoices' &&
                    st === 'Posted' &&
                    can(CN_PERM.prepare) && {
                      label: 'Create credit note',
                      onSelect: () => setCrediting(true),
                    },
                  ...pe.menuItems,
                  may('cancel') && {
                    label: 'Cancel document',
                    danger: true,
                    onSelect: () => setAct('cancel'),
                  },
                ]}
              />
              {pe.node}
              {sodBlocked && k.from.approve.includes(st) ? (
                <StatusMessage
                  kind="empty"
                  title="Another person must approve this"
                  description="You prepared this document, so you cannot approve it (segregation of duties)."
                />
              ) : null}
              {pv.error ? <ErrorNote error={pv.error} /> : null}
              <DocumentSummary
                partyLabel={k.party === 'customer' ? 'Customer' : k.party === 'vendor' ? 'Vendor' : undefined}
                party={k.party ? party(k.party === 'customer' ? doc.customerId : doc.vendorId) : undefined}
                facts={[
                  { label: 'Number', value: d(doc.internalDocumentNumber) },
                  { label: 'Draft reference', value: doc.draftReference },
                  ...(k.kind === 'purchase-invoices'
                    ? [
                        { label: 'Vendor invoice no.', value: d(doc.supplierExternalInvoiceRef) },
                        { label: 'Vendor invoice date', value: d(doc.supplierInvoiceDate) },
                        { label: 'Received', value: d(doc.receivedDate) },
                      ]
                    : []),
                  { label: 'Accounting date', value: doc.accountingDate },
                  ...(settlement || k.kind === 'journal-vouchers'
                    ? []
                    : [
                        { label: 'Tax date', value: d(doc.taxDate) },
                        { label: 'Due date', value: d(doc.dueDate) },
                      ]),
                  // INVOICE-001: service period, project, contact, branch / TRN, pay-to bank (masked).
                  ...(k.kind === 'sales-invoices' ? extrasReadback(doc) : []),
                  { label: 'Currency', value: doc.transactionCurrencyCode },
                  { label: 'Approval', value: words(doc.approvalStatus) },
                  { label: 'Posting', value: words(doc.postingStatus) },
                  ...(doc.settlementStatus
                    ? [{ label: 'Settlement', value: words(doc.settlementStatus) }]
                    : []),
                  ...(k.kind === 'purchase-invoices'
                    ? [
                        { label: 'Matching', value: words(doc.matchingStatus) },
                        { label: 'Without PO', value: doc.isNonPoDirectExpense ? 'Yes' : 'No' },
                        { label: 'Reverse charge', value: doc.isReverseCharge ? 'Yes' : 'No' },
                      ]
                    : []),
                  ...(doc.directExpenseReason
                    ? [
                        {
                          label: k.kind === 'journal-vouchers' ? 'Narration' : 'Reason',
                          value: doc.directExpenseReason,
                        },
                      ]
                    : []),
                  ...(doc.originalEvidenceFileName
                    ? [{ label: 'Evidence', value: doc.originalEvidenceFileName }]
                    : []),
                  { label: 'Created', value: dt(doc.createdAtUtc) },
                ]}
              />
              {k.kind === 'journal-vouchers' ? (
                <Section title={`Lines (${det.lines.length})`}>
                  <DataTable
                    caption="Journal voucher lines"
                    rows={det.lines}
                    rowKey={(l) => l.id}
                    emptyTitle="No lines"
                    columns={[
                      { key: 'n', header: '#', cell: (l) => l.lineNumber },
                      { key: 'acc', header: 'Account', cell: (l) => acc(l.glAccountId) },
                      {
                        key: 'cc',
                        header: 'Cost centre',
                        cell: (l) => names.centre(l.costCentreId),
                        hideOnMobile: true,
                      },
                      { key: 'desc', header: 'Note', cell: (l) => d(l.description), hideOnMobile: true },
                      { key: 'cur', header: 'Currency', cell: (l) => d(l.currencyCode) },
                      {
                        key: 'dr',
                        header: 'Debit',
                        align: right,
                        cell: (l) => (Number(l.debitAmount) ? aed(l.debitAmount) : ''),
                      },
                      {
                        key: 'cr',
                        header: 'Credit',
                        align: right,
                        cell: (l) => (Number(l.creditAmount) ? aed(l.creditAmount) : ''),
                      },
                      ...(lineEditGate.show ? [lineCol] : []),
                    ]}
                  />
                </Section>
              ) : settlement ? (
                <>
                  <Section title={k.kind === 'receipts' ? 'Money received' : 'Paid from'}>
                    <DataTable
                      caption="Funding lines"
                      rows={det.fundingLines}
                      rowKey={(f) => f.id}
                      emptyTitle="No funding lines"
                      columns={[
                        { key: 'm', header: 'Method', cell: (f) => names.method(f.paymentMethodId) },
                        {
                          key: 'b',
                          header: 'Bank / cash account',
                          cell: (f) => names.bank(f.companyBankAccountId),
                        },
                        { key: 'v', header: 'Value date', cell: (f) => formatDate(f.valueDate) },
                        {
                          key: 'r',
                          header: 'Reference',
                          cell: (f) => d(f.paymentReference),
                          hideOnMobile: true,
                        },
                        { key: 'a', header: 'Amount', align: right, cell: (f) => aed(f.originalAmount) },
                      ]}
                    />
                  </Section>
                  <Section title="Invoices settled">
                    <DataTable
                      caption="Allocations"
                      rows={allocLines}
                      rowKey={(l) => l.id}
                      emptyTitle="Not allocated to any invoice"
                      columns={[
                        { key: 'n', header: '#', cell: (l) => l.lineNumber },
                        {
                          key: 'i',
                          header: 'Invoice',
                          cell: (l) =>
                            item(k.kind === 'receipts' ? l.priorTaxEventId : l.originalDocumentLineId),
                        },
                        { key: 'a', header: 'Amount', align: right, cell: (l) => aed(l.netAmount) },
                      ]}
                    />
                  </Section>
                  {plainLines.length ? (
                    <Section title="Other lines">
                      <DataTable
                        caption="Other lines"
                        rows={plainLines}
                        rowKey={(l) => l.id}
                        columns={[
                          { key: 'd', header: 'Description', cell: (l) => d(l.description) },
                          { key: 'c', header: 'Type', cell: (l) => words(l.classification) },
                          { key: 'a', header: 'Amount', align: right, cell: (l) => aed(l.grossAmount) },
                        ]}
                      />
                    </Section>
                  ) : null}
                </>
              ) : (
                <Section title={`Lines (${det.lines.length})`}>
                  <DataTable
                    caption="Invoice lines"
                    rows={det.lines}
                    rowKey={(l) => l.id}
                    emptyTitle="No lines"
                    columns={[
                      { key: 'n', header: '#', cell: (l) => l.lineNumber },
                      { key: 'desc', header: 'Description', cell: (l) => l.description },
                      {
                        key: 'svc',
                        header: 'Service',
                        cell: (l) => (l.serviceId ? names.service(l.serviceId) : '—'),
                        hideOnMobile: true,
                      },
                      {
                        key: 'q',
                        header: 'Qty',
                        align: right,
                        cell: (l) => [l.quantity, l.uomCode].filter((x) => x != null && x !== '').join(' '),
                      },
                      { key: 'r', header: 'Rate', align: right, cell: (l) => aed(l.unitRate) },
                      // BE-147: discount carried from the order (or typed on the invoice), read-only here.
                      ...(det.lines.some((l) => Number(l.discountAmount ?? 0) > 0)
                        ? [
                            {
                              key: 'disc',
                              header: 'Discount',
                              align: right,
                              hideOnMobile: true,
                              cell: (l: (typeof det.lines)[number]) =>
                                Number(l.discountAmount ?? 0) > 0 ? aed(l.discountAmount) : '—',
                            },
                          ]
                        : []),
                      { key: 'net', header: 'Net', align: right, cell: (l) => aed(l.netAmount) },
                      {
                        key: 'vat',
                        header: 'VAT',
                        align: right,
                        cell: (l) =>
                          l.vatRateId ? `${aed(l.taxAmount)} (${l.taxRatePercentage ?? 0}%)` : 'Not set',
                      },
                      { key: 'g', header: 'Total', align: right, cell: (l) => aed(l.grossAmount) },
                      ...(lineEditGate.show ? [lineCol] : []),
                    ]}
                  />
                </Section>
              )}
              <TotalsPanel
                label="Document totals"
                rows={[
                  ...(settlement || k.kind === 'journal-vouchers'
                    ? [{ label: 'Amount', value: aed(doc.grossAmount) }]
                    : [
                        { label: 'Sub total', value: aed(doc.netAmount) },
                        { label: 'VAT', value: aed(doc.taxAmount) },
                      ]),
                  {
                    label: `Total (${doc.transactionCurrencyCode})`,
                    value: aed(doc.grossAmount),
                    total: true,
                  },
                  ...(doc.transactionCurrencyCode !== 'AED'
                    ? [{ label: 'Total (AED)', value: aed(doc.grossAmountAed) }]
                    : []),
                ]}
              />
              <Section title="Approval history">
                <DataTable
                  caption="Approval history"
                  rows={det.approvals}
                  rowKey={(a) => a.id}
                  emptyTitle="No approval actions yet"
                  columns={[
                    { key: 'w', header: 'When', cell: (a) => dt(a.createdAtUtc) },
                    { key: 's', header: 'Stage', cell: (a) => words(a.approvalStage) },
                    { key: 'a', header: 'Action', cell: (a) => words(a.action) },
                    { key: 'r', header: 'Reason', cell: (a) => d(a.reason) },
                  ]}
                />
              </Section>

              <Dialog
                open={!!act}
                onClose={() => {
                  w.reset();
                  setAct(undefined);
                }}
                title={act ? `${ACT_LABEL[act]} — ${docNo(doc)}` : ''}
                description={
                  act === 'approve'
                    ? 'Approving does not post to the ledger or move money. Posting is done by the accounts team after sign-off.'
                    : act === 'cancel'
                      ? 'A cancelled document cannot be used again.'
                      : 'The document will wait for approval.'
                }
              >
                <form
                  noValidate
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (act && !w.isPending) run(act);
                  }}
                >
                  <TextareaField
                    label={act === 'cancel' && k.cancelReason ? 'Reason' : 'Reason (optional)'}
                    required={act === 'cancel' && k.cancelReason}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  {w.error ? <ErrorNote error={w.error} /> : null}
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={() => setAct(undefined)}>
                      Back
                    </Button>
                    <Button
                      type="submit"
                      variant={act === 'cancel' ? 'danger' : 'primary'}
                      busy={w.isPending}
                      disabled={act === 'cancel' && k.cancelReason && !reason.trim()}
                    >
                      {act ? ACT_LABEL[act] : ''}
                    </Button>
                  </div>
                </form>
              </Dialog>

              <Dialog
                open={!!preview}
                onClose={() => setPreview(undefined)}
                title={`Posting preview — ${docNo(doc)}`}
                description="What the ledger entry would be. Nothing is posted from this screen."
                size="lg"
              >
                {preview ? <PreviewBody p={preview} acc={acc} /> : null}
              </Dialog>

              {editing ? (
                <DocForm
                  kind={k.kind}
                  open={editing}
                  edit={det}
                  onClose={() => setEditing(false)}
                  onDone={() => {
                    setEditing(false);
                    toast({ title: 'Changes saved' });
                  }}
                />
              ) : null}
              {crediting ? (
                <CreditNoteForm
                  invoice={det}
                  onClose={() => setCrediting(false)}
                  onDone={(cid) => {
                    setCrediting(false);
                    toast({ title: 'Credit note saved as draft' });
                    void navigate({ to: '/finance/credit-notes/$id', params: { id: cid } });
                  }}
                />
              ) : null}
              {lineChange && !settlement ? (
                <DocForm
                  kind={k.kind}
                  open
                  edit={det}
                  line={lineChange}
                  onClose={() => setLineChange(undefined)}
                  onDone={() => {
                    const removed = lineChange.mode === 'remove';
                    setLineChange(undefined);
                    toast({ title: removed ? 'Line removed' : 'Line saved' });
                  }}
                />
              ) : null}
            </>
          );
        }}
      </Loadable>
    </div>
  );
}

function PreviewBody({ p, acc }: { p: Preview; acc: (id: unknown) => string }) {
  const lines = (p.proposedJournalLines ?? p.proposedLines ?? []).map((l, i) => ({ ...l, key: `${i}` }));
  const dr = lines.reduce((s, l) => s + Number(l.debitAed || 0), 0);
  const cr = lines.reduce((s, l) => s + Number(l.creditAed || 0), 0);
  const ready = p.isReadyToPost ?? (p.blockers ?? []).length === 0;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Badge tone={ready ? 'success' : 'danger'}>{ready ? 'Ready to post' : 'Not ready to post'}</Badge>
        {p.isBalanced === undefined ? null : (
          <Badge tone={p.isBalanced ? 'success' : 'danger'}>
            {p.isBalanced ? 'Balanced' : 'Not balanced'}
          </Badge>
        )}
      </div>
      {(p.blockers ?? []).length ? (
        <div role="alert" className="space-y-1 rounded-lg border border-danger/30 p-3 text-body-s">
          <p className="font-semibold text-danger">Must be fixed first</p>
          <ul className="list-disc pl-5">
            {p.blockers!.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {(p.warnings ?? []).length ? (
        <div className="space-y-1 rounded-lg border border-warning/30 p-3 text-body-s">
          <p className="font-semibold">Warnings</p>
          <ul className="list-disc pl-5">
            {p.warnings!.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <DataTable
        caption="Proposed ledger lines"
        rows={lines}
        rowKey={(l) => l.key}
        emptyTitle="No ledger lines proposed"
        columns={[
          {
            key: 'a',
            header: 'Account',
            cell: (l) =>
              'accountCode' in l && l.accountCode
                ? `${String(l.accountCode)} · ${String((l as { accountName?: string }).accountName ?? '')}`
                : acc(l.glAccountId),
          },
          { key: 'r', header: 'Role', cell: (l) => words(l.accountRole), hideOnMobile: true },
          {
            key: 'dr',
            header: 'Debit (AED)',
            align: right,
            cell: (l) => (Number(l.debitAed) ? aed(l.debitAed) : ''),
          },
          {
            key: 'cr',
            header: 'Credit (AED)',
            align: right,
            cell: (l) => (Number(l.creditAed) ? aed(l.creditAed) : ''),
          },
        ]}
        footer={
          lines.length ? (
            <p className="text-right text-body-s font-medium">
              Debits {aed(dr)} · Credits {aed(cr)}
            </p>
          ) : null
        }
      />
      <p className="text-body-s text-fg-muted">
        Posting needs accountant sign-off (FIN-001) and is not available in this application yet.
      </p>
    </div>
  );
}
