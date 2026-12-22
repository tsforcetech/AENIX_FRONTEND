import { Link, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { DataTable } from '@/shared/ui/DataTable';
import { DocumentHeader, DocumentSummary } from '@/shared/ui/DocumentHeader';
import { TotalsPanel } from '@/shared/ui/DocumentForm';
import { SelectField, TextField } from '@/shared/ui/Field';
import { today } from '@/features/commercial/commercial-api';
import { LineGrid, type GridCol, type GridValue } from '@/features/ops-shared/LineGrid';
import { Loadable, Section, d, dt } from '@/features/ops-shared/ops-ui';
import { usePrintExport } from '@/features/documents/PrintButton';
import { FIN, aed, useFinCan, useFinGet, useFinWrite, words } from './finance-api';
import { right, useNames } from './finance-ui';
import {
  ConfirmDialog,
  Denied,
  FormDialog,
  NotPostedNote,
  Problem,
  SodNote,
  StatusBadge,
  formGrid,
  nul,
  useIsMe,
  type ConfirmSpec,
} from './accounts-d-ui';
import type { DocDetail, FinDoc, FinLine } from './docs-api';
import { creditLinesBody, creditNoteProblem, DISPOSITIONS, canRestore } from './credit-note';

/**
 * Customer credit notes (BE-006, FE-BE-HANDOFF-DEC14-HOTFIX-001 §6): prepared from a Posted sales invoice
 * (POST /accounts/customer-credit-notes, finance.credit_note.prepare), submitted by the preparer
 * (…/{id}/submit, Draft only), approved by someone else (…/{id}/approve, finance.credit_note.approve;
 * the creator or submitter cannot approve — 409 SegregationOfDuties). Posting (…/post) is FIN-001: not offered.
 * There is no credit-note list endpoint: credit notes appear in the sales invoice register.
 */
export const CN_PERM = {
  prepare: 'finance.credit_note.prepare',
  approve: 'finance.credit_note.approve',
  view: 'finance.sales_invoice.view',
} as const;
const CN = `${FIN}/customer-credit-notes`;

interface CreditNoteDetail {
  document: FinDoc;
  lines: FinLine[];
  disposition?: {
    dispositionType?: string;
    restoreSourceCapacity?: boolean;
    reason?: string;
    evidenceReference?: string | null;
    approvalStatus?: string;
  } | null;
  excessCreditBalance?: { remainingCreditAmount?: number; currencyCode?: string; status?: string } | null;
}

/** New credit note against a posted invoice: one row per invoice line; a blank or zero quantity is left out. */
export function CreditNoteForm({
  invoice,
  onClose,
  onDone,
}: {
  invoice: DocDetail;
  onClose: () => void;
  onDone: (id: string) => void;
}) {
  const w = useFinWrite();
  const [h, setH] = useState({
    creditDate: today(),
    accountingDate: today(),
    dispositionType: 'PriceReduction',
    restoreSourceCapacity: false,
    reason: '',
    evidenceReference: '',
  });
  const [rows, setRows] = useState<GridValue[]>(() =>
    invoice.lines.map((l) => ({
      id: l.id,
      description: l.description,
      original: `${l.quantity} ${l.uomCode} × ${aed(l.unitRate)}`,
      quantity: String(l.quantity),
      unitRate: String(l.unitRate),
    })),
  );
  const [problem, setProblem] = useState<string>();
  const cols: GridCol[] = [
    { key: 'description', label: 'Invoice line', readOnly: true, width: '40%' },
    { key: 'original', label: 'Invoiced', readOnly: true, width: '24%' },
    { key: 'quantity', label: 'Credit qty', kind: 'number', width: '16%', hint: '0 = leave out' },
    { key: 'unitRate', label: 'Rate', kind: 'number', width: '20%' },
  ];
  const set = (k: keyof typeof h) => (v: string | boolean) => setH((o) => ({ ...o, [k]: v }));
  const submit = () => {
    const p = creditNoteProblem(h.reason, rows);
    setProblem(p || undefined);
    if (p) return;
    w.mutate(
      {
        method: 'post',
        path: CN,
        body: {
          originalSalesInvoiceId: invoice.document.id,
          creditDate: h.creditDate,
          accountingDate: h.accountingDate,
          dispositionType: h.dispositionType,
          restoreSourceCapacity: canRestore(h.dispositionType) && h.restoreSourceCapacity,
          reason: h.reason.trim(),
          evidenceReference: nul(h.evidenceReference),
          lines: creditLinesBody(invoice.lines, rows),
        },
      },
      {
        onSuccess: (r) => {
          const id = (r as { document?: { id?: string } } | undefined)?.document?.id;
          if (id) onDone(id);
        },
      },
    );
  };
  const doc = invoice.document;
  return (
    <FormDialog
      open
      onClose={onClose}
      title={`Credit note for ${doc.internalDocumentNumber || doc.draftReference}`}
      description="The credit note is saved as a draft. You submit it; another person approves it. Posting is done by the accounts team."
      error={w.error}
      busy={w.isPending}
      submit="Save as draft"
      onSubmit={submit}
    >
      <div className={formGrid}>
        <TextField
          label="Credit date"
          type="date"
          required
          value={h.creditDate}
          onChange={(e) => set('creditDate')(e.target.value)}
        />
        <TextField
          label="Accounting date"
          type="date"
          required
          value={h.accountingDate}
          onChange={(e) => set('accountingDate')(e.target.value)}
        />
        <SelectField
          label="Why is it credited?"
          value={h.dispositionType}
          onChange={(e) => set('dispositionType')(e.target.value)}
          options={DISPOSITIONS.map((x) => ({ value: x.value, label: x.label }))}
        />
        <TextField label="Reason" required value={h.reason} onChange={(e) => set('reason')(e.target.value)} />
        <TextField
          label="Evidence reference"
          value={h.evidenceReference}
          onChange={(e) => set('evidenceReference')(e.target.value)}
          hint="Customer letter, dispute or approval number"
        />
        {canRestore(h.dispositionType) ? (
          <label className="flex items-center gap-2 self-end pb-2 text-body-s">
            <input
              type="checkbox"
              className="size-4"
              checked={h.restoreSourceCapacity}
              onChange={(e) => set('restoreSourceCapacity')(e.target.checked)}
            />
            Make the credited charges billable again
          </label>
        ) : null}
      </div>
      <LineGrid caption="Lines to credit" cols={cols} rows={rows} fixed onChange={setRows} />
      <p className="text-body-s text-fg-muted">
        VAT follows the original invoice line. The credit for a line cannot be more than what is left on it.
      </p>
      <Problem text={problem} />
    </FormDialog>
  );
}

export function CreditNotePage() {
  const { id } = useParams({ strict: false });
  const can = useFinCan();
  const isMe = useIsMe();
  const allowed = can(CN_PERM.view);
  const q = useFinGet<CreditNoteDetail>(`${CN}/${encodeURIComponent(String(id ?? ''))}`, allowed);
  const customers = useNames('customers', allowed);
  const w = useFinWrite();
  const [act, setAct] = useState<ConfirmSpec>();
  const doc = q.data?.document;
  const label = doc ? doc.internalDocumentNumber || doc.draftReference : 'Credit note';
  const pe = usePrintExport({
    documents: [{ code: 'CREDIT_NOTE', label: 'Credit note' }],
    sourceResourceId: doc?.id,
    sourceLabel: label,
  });
  if (!allowed) return <Denied title="Credit note" what="credit notes" />;
  return (
    <div className="space-y-5">
      <Loadable q={q}>
        {(det) => {
          const c = det.document;
          const st = c.documentStatus;
          const mine = isMe(c.createdByUserId);
          const stamp = { concurrencyStamp: c.concurrencyStamp };
          const canSubmit = st === 'Draft' && can(CN_PERM.prepare);
          const approvable = st === 'Submitted' || st === 'UnderReview';
          const canApprove = approvable && can(CN_PERM.approve) && !mine;
          const submitSpec: ConfirmSpec = {
            title: `Submit ${label}`,
            description: 'The credit note will wait for another person to approve it.',
            confirm: 'Submit for approval',
            path: `${CN}/${encodeURIComponent(c.id)}/submit`,
            body: (reason) => ({ ...stamp, reason: reason || null }),
            reason: 'optional',
            done: 'Submitted for approval',
          };
          const approveSpec: ConfirmSpec = {
            title: `Approve ${label}`,
            description:
              'Approving does not post to the ledger. Posting is done by the accounts team after sign-off.',
            confirm: 'Approve',
            path: `${CN}/${encodeURIComponent(c.id)}/approve`,
            body: (reason) => ({ ...stamp, reason: reason || null }),
            reason: 'optional',
            done: 'Approved',
          };
          const disp = det.disposition;
          const kind = disp?.dispositionType ?? c.customerCreditDisposition;
          const original = typeof c.originalDocumentId === 'string' ? c.originalDocumentId : '';
          return (
            <>
              <DocumentHeader
                back={{ to: '/finance/docs/sales-invoices', label: 'Sales invoices' }}
                title={`Credit note ${label}`}
                status={<StatusBadge s={st} />}
                badges={<Badge tone="warning">Credit note</Badge>}
                subtitle={customers(c.customerId)}
                print={pe.printButton}
                primary={
                  canSubmit
                    ? { label: 'Submit', onClick: () => setAct(submitSpec) }
                    : canApprove
                      ? { label: 'Approve', onClick: () => setAct(approveSpec) }
                      : undefined
                }
                moreBusy={pe.busy}
                more={[...pe.menuItems]}
              />
              {pe.node}
              {approvable && mine && can(CN_PERM.approve) ? (
                <SodNote text="You prepared or submitted this credit note, so another person must approve it." />
              ) : null}
              <DocumentSummary
                partyLabel="Customer"
                party={customers(c.customerId)}
                facts={[
                  { label: 'Number', value: d(c.internalDocumentNumber) },
                  { label: 'Draft reference', value: c.draftReference },
                  {
                    label: 'Original invoice',
                    value: original ? (
                      <Link
                        to="/finance/docs/$kind/$id"
                        params={{ kind: 'sales-invoices', id: original }}
                        className="text-link"
                      >
                        Open invoice
                      </Link>
                    ) : (
                      '—'
                    ),
                  },
                  { label: 'Credit date', value: d(c.dateOfSupply) },
                  { label: 'Accounting date', value: c.accountingDate },
                  { label: 'Type', value: DISPOSITIONS.find((x) => x.value === kind)?.label ?? words(kind) },
                  ...(disp?.restoreSourceCapacity ? [{ label: 'Charges billable again', value: 'Yes' }] : []),
                  { label: 'Reason', value: d(disp?.reason ?? c.directExpenseReason) },
                  { label: 'Evidence', value: d(disp?.evidenceReference ?? c.originalEvidenceFileName) },
                  { label: 'Currency', value: c.transactionCurrencyCode },
                  { label: 'Approval', value: words(c.approvalStatus) },
                  { label: 'Posting', value: words(c.postingStatus) },
                  { label: 'Created', value: dt(c.createdAtUtc) },
                ]}
              />
              <Section title={`Lines (${det.lines.length})`}>
                <DataTable
                  caption="Credit note lines"
                  rows={det.lines}
                  rowKey={(l) => l.id}
                  emptyTitle="No lines"
                  columns={[
                    { key: 'n', header: '#', cell: (l) => l.lineNumber },
                    { key: 'desc', header: 'Description', cell: (l) => l.description },
                    {
                      key: 'q',
                      header: 'Qty',
                      align: right,
                      cell: (l) => [l.quantity, l.uomCode].filter((x) => x != null && x !== '').join(' '),
                    },
                    { key: 'r', header: 'Rate', align: right, cell: (l) => aed(l.unitRate) },
                    { key: 'net', header: 'Net', align: right, cell: (l) => aed(l.netAmount) },
                    { key: 'vat', header: 'VAT', align: right, cell: (l) => aed(l.taxAmount) },
                    { key: 'g', header: 'Total', align: right, cell: (l) => aed(l.grossAmount) },
                  ]}
                />
              </Section>
              <TotalsPanel
                label="Credit note totals"
                rows={[
                  { label: 'Sub total', value: aed(c.netAmount) },
                  { label: 'VAT', value: aed(c.taxAmount) },
                  { label: `Total (${c.transactionCurrencyCode})`, value: aed(c.grossAmount), total: true },
                ]}
              />
              <NotPostedNote what="Approval does not change the customer balance." />
              <ConfirmDialog spec={act} onClose={() => setAct(undefined)} write={w} />
            </>
          );
        }}
      </Loadable>
    </div>
  );
}
