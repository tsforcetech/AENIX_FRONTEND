import { useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Card } from '@/shared/ui/Card';
import { ComboboxField } from '@/shared/ui/Combobox';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { ListPage, optionViews } from '@/shared/ui/ListPage';
import { today } from '@/features/commercial/commercial-api';
import { Loadable, d, dt } from '@/features/ops-shared/ops-ui';
import { FIN, useFinCan, useFinGet, useFinWrite, words } from './finance-api';
import { useNames } from './finance-ui';
import { docNo } from './docs-api';
import { PERM, P, cents, qs, type ContraDetail } from './accounts-d-api';
import {
  ConfirmDialog,
  Denied,
  FormDialog,
  Money,
  NotPostedNote,
  Problem,
  RowLink,
  SodNote,
  StatusBadge,
  crumbs,
  formGrid,
  nul,
  useCompanyBanks,
  useGlAccounts,
  useIsMe,
  type ConfirmSpec,
} from './accounts-d-ui';
import { usePrintExport } from '@/features/documents/PrintButton';
import { DocumentHeader } from '@/shared/ui/DocumentHeader';
import { usePrintRowAction } from '@/features/ops-shared/row-print';
import { actionsColumn } from '@/shared/ui/RowActions';

/**
 * Contra vouchers (GLE:348-431, CVS): transfers between the company's own bank and cash accounts. Create,
 * submit, approve (another person, CVS:308) and cancel. There is no edit endpoint: cancel and create again.
 * `/post` and `/reverse` are FIN-001 and never called.
 */
const PAGE = 25;
const STATUSES = ['Draft', 'Submitted', 'Approved', 'Posted', 'Reversed', 'Cancelled'];

export function ContraListPage() {
  const can = useFinCan();
  const navigate = useNavigate();
  const allowed = can(PERM.contra.view);
  const banks = useCompanyBanks(allowed);
  const [f, setF] = useState({ status: '', companyBankAccountId: '', fromDate: '', toDate: '' });
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const badDates = !!(f.fromDate && f.toDate && f.toDate < f.fromDate);
  const q = useFinGet<{ items: ContraDetail[]; totalCount: number }>(
    `${P.contra}?${qs({ ...f, page, pageSize: PAGE })}`,
    allowed && !badDates,
  );
  const printAction = usePrintRowAction<ContraDetail>(
    'CONTRA_VOUCHER',
    (x) => x.transfer.id,
    (x) => docNo(x.document),
  );
  if (!allowed) return <Denied title="Contra vouchers" />;
  const set = (k: keyof typeof f) => (v: string) => {
    setPage(1);
    setF((o) => ({ ...o, [k]: v }));
  };
  const open = (id: string) => void navigate({ to: '/finance/contra-vouchers/$id', params: { id } });
  return (
    <>
      <ListPage
        title="Contra vouchers"
        crumbs={crumbs}
        description="Transfers between your own bank and cash accounts. Prepare, submit and approve here; the transfer reaches the ledger only when it is posted after accountant sign-off."
        newLabel="New contra voucher"
        onNew={can(PERM.contra.prepare) ? () => setCreating(true) : undefined}
        views={optionViews('Contra vouchers', [
          { value: '', label: 'All statuses' },
          ...STATUSES.map((s) => ({ value: s, label: words(s) })),
        ])}
        view={f.status}
        onView={(v) => set('status')(v)}
        filterCount={[f.companyBankAccountId, f.fromDate, f.toDate].filter(Boolean).length}
        onClearFilters={() => {
          set('companyBankAccountId')('');
          set('fromDate')('');
          set('toDate')('');
        }}
        filters={
          <>
            <ComboboxField
              label="Bank or cash account"
              options={[{ value: '', label: 'All accounts' }, ...banks.options]}
              value={f.companyBankAccountId}
              onChange={set('companyBankAccountId')}
              hint={banks.allowed ? undefined : 'List unavailable for your account.'}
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
              error={badDates ? 'The end date is before the start date.' : undefined}
            />
          </>
        }
      >
        <DataTable
          caption="Contra vouchers"
          exportName="Contra vouchers"
          rows={badDates ? [] : q.data?.items}
          loading={q.isPending && !badDates}
          error={q.error}
          rowKey={(x) => x.document.id}
          onRowClick={(x) => open(x.document.id)}
          emptyTitle="No contra vouchers found"
          emptyDescription="Change the filters, or record a new transfer."
          columns={[
            {
              key: 'no',
              header: 'Number',
              cell: (x) => (
                <RowLink to={`/finance/contra-vouchers/${x.document.id}`}>{docNo(x.document)}</RowLink>
              ),
            },
            { key: 'date', header: 'Transfer date', cell: (x) => x.transfer.transferDate },
            { key: 'from', header: 'From', cell: (x) => banks.name(x.transfer.sourceCompanyBankAccountId) },
            {
              key: 'to',
              header: 'To',
              cell: (x) => banks.name(x.transfer.destinationCompanyBankAccountId),
              hideOnMobile: true,
            },
            {
              key: 'amt',
              header: 'Amount',
              align: 'right',
              cell: (x) => <Money v={x.transfer.sourceAmount} cur={x.transfer.sourceCurrencyCode} />,
            },
            { key: 'st', header: 'Status', cell: (x) => <StatusBadge s={x.document.documentStatus} /> },
            // No edit or delete endpoint for contra vouchers: Open and Print only.
            actionsColumn<ContraDetail>(
              (x) => docNo(x.document),
              (x) => [
                { kind: 'open', to: '/finance/contra-vouchers/$id', params: { id: x.document.id } },
                printAction(x),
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
      {creating ? (
        <ContraForm
          onClose={() => setCreating(false)}
          onDone={(id) => {
            setCreating(false);
            if (id) open(id);
          }}
        />
      ) : null}
    </>
  );
}

/** CreateContraVoucherRequest (GLD:236-249; CVS:95-141). */
function ContraForm({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const w = useFinWrite();
  const banks = useCompanyBanks();
  const gl = useGlAccounts();
  const methodOpts = useMethodOptions();
  const [h, setH] = useState({
    transferDate: today(),
    source: '',
    destination: '',
    sourceAmount: '',
    destinationAmount: '',
    feeAmount: '0',
    feeGlAccountId: '',
    paymentMethodId: '',
    referenceNumber: '',
    evidenceReference: '',
    notes: '',
    fxRateOverride: '',
    fxRateReason: '',
  });
  const can = useFinCan();
  // BE-019: an exchange-rate override needs finance.fx_override; without it the field is not offered.
  const mayOverride = can('finance.fx_override');
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));
  const src = banks.get(h.source);
  const dst = banks.get(h.destination);
  const interCurrency = !!(src?.currencyCode && dst?.currencyCode && src.currencyCode !== dst.currencyCode);
  const overriding = mayOverride && interCurrency && !!h.fxRateOverride.trim();
  const submit = () => {
    const amt = Number(h.sourceAmount);
    const fee = Number(h.feeAmount || 0);
    const p = !h.source
      ? 'Choose the account the money leaves.'
      : !h.destination
        ? 'Choose the account the money goes to.'
        : h.source === h.destination
          ? 'The two accounts must be different.'
          : !(amt > 0)
            ? 'Enter an amount greater than zero.'
            : !Number.isFinite(fee) || fee < 0
              ? 'Bank charges cannot be negative.'
              : fee > 0 && !h.feeGlAccountId
                ? 'Choose the expense account for the bank charges.'
                : interCurrency && h.destinationAmount && !(Number(h.destinationAmount) > 0)
                  ? 'The amount received must be greater than zero.'
                  : overriding && !(Number(h.fxRateOverride) > 0)
                    ? 'The exchange rate must be greater than zero.'
                    : overriding && !h.fxRateReason.trim()
                      ? 'Give the reason for using a different exchange rate.'
                      : undefined;
    setProblem(p);
    if (p) return;
    w.mutate(
      {
        method: 'post',
        path: P.contra,
        body: {
          transferDate: h.transferDate,
          sourceCompanyBankAccountId: h.source,
          destinationCompanyBankAccountId: h.destination,
          sourceAmount: amt,
          // Same currency: the server requires destination = source when sent, so it is left out (CVS:120).
          destinationAmount: interCurrency && h.destinationAmount ? Number(h.destinationAmount) : null,
          fxRateOverride: overriding ? Number(h.fxRateOverride) : null,
          fxRateReason: overriding ? h.fxRateReason.trim() : null,
          feeAmount: fee,
          feeGlAccountId: fee > 0 ? h.feeGlAccountId : null,
          paymentMethodId: nul(h.paymentMethodId),
          referenceNumber: nul(h.referenceNumber),
          evidenceReference: nul(h.evidenceReference),
          notes: nul(h.notes),
        },
      },
      { onSuccess: (r) => onDone(((r as ContraDetail | undefined)?.document?.id as string) ?? '') },
    );
  };
  const sameCur = src?.currencyCode && src.currencyCode === dst?.currencyCode;
  return (
    <FormDialog
      open
      onClose={onClose}
      title="New contra voucher"
      description="Record money moving between two of your own accounts, for example a cash deposit into the bank. Another person approves it."
      error={w.error}
      busy={w.isPending}
      submit="Create draft"
      onSubmit={submit}
    >
      <div className={formGrid}>
        <TextField
          label="Transfer date"
          type="date"
          required
          value={h.transferDate}
          onChange={(e) => set('transferDate')(e.target.value)}
        />
        <ComboboxField
          label="From account"
          required
          options={banks.options}
          value={h.source}
          onChange={set('source')}
          hint={banks.allowed ? 'Where the money leaves' : 'List unavailable for your account.'}
        />
        <ComboboxField
          label="To account"
          required
          options={banks.options.filter((o) => o.value !== h.source)}
          value={h.destination}
          onChange={set('destination')}
          hint="Where the money arrives"
        />
        <TextField
          label={`Amount sent${src?.currencyCode ? ` (${src.currencyCode})` : ''}`}
          required
          inputMode="decimal"
          value={h.sourceAmount}
          onChange={(e) => set('sourceAmount')(e.target.value)}
        />
        {interCurrency ? (
          <TextField
            label={`Amount received (${dst?.currencyCode ?? ''})`}
            inputMode="decimal"
            value={h.destinationAmount}
            onChange={(e) => set('destinationAmount')(e.target.value)}
            hint="Leave blank to convert at the day's exchange rate."
          />
        ) : null}
        {interCurrency && mayOverride ? (
          <>
            <TextField
              label="Exchange rate (override)"
              inputMode="decimal"
              value={h.fxRateOverride}
              onChange={(e) => set('fxRateOverride')(e.target.value)}
              hint="Leave blank to use the day's rate."
            />
            {h.fxRateOverride.trim() ? (
              <TextField
                label="Reason for this rate"
                required
                value={h.fxRateReason}
                onChange={(e) => set('fxRateReason')(e.target.value)}
              />
            ) : null}
          </>
        ) : null}
        <TextField
          label="Bank charges"
          inputMode="decimal"
          value={h.feeAmount}
          onChange={(e) => set('feeAmount')(e.target.value)}
        />
        {Number(h.feeAmount || 0) > 0 ? (
          <ComboboxField
            label="Charges expense account"
            required
            options={gl.options((a) => !a.controlAccountRole)}
            value={h.feeGlAccountId}
            onChange={set('feeGlAccountId')}
          />
        ) : null}
        <ComboboxField
          label="Payment method"
          options={[{ value: '', label: 'None' }, ...methodOpts]}
          value={h.paymentMethodId}
          onChange={set('paymentMethodId')}
        />
        <TextField
          label="Reference"
          value={h.referenceNumber}
          onChange={(e) => set('referenceNumber')(e.target.value)}
        />
        <TextField
          label="Evidence reference"
          value={h.evidenceReference}
          onChange={(e) => set('evidenceReference')(e.target.value)}
          hint="For example the deposit slip number."
        />
      </div>
      <TextareaField label="Notes" value={h.notes} onChange={(e) => set('notes')(e.target.value)} />
      {sameCur && Number(h.sourceAmount) > 0 ? (
        <p className="text-right text-body-s text-fg-muted">
          {dst?.accountName} receives <Money v={cents(h.sourceAmount) / 100} cur={dst?.currencyCode} />
        </p>
      ) : null}
      <Problem text={problem} />
    </FormDialog>
  );
}

/** Active payment methods (CSE:36-40), labelled "CODE · Name". */
function useMethodOptions() {
  const can = useFinCan();
  const q = useFinGet<{ id: string; code: string; name: string; isActive?: boolean }[]>(
    `${FIN}/payment-methods`,
    can(PERM.fundingAccounts),
  );
  return (q.data ?? [])
    .filter((m) => m.isActive !== false)
    .map((m) => ({ value: m.id, label: `${m.code} · ${m.name}` }));
}

export function ContraPage() {
  const { id } = useParams({ strict: false });
  const can = useFinCan();
  const isMe = useIsMe();
  const allowed = can(PERM.contra.view);
  const q = useFinGet<ContraDetail>(`${P.contra}/${encodeURIComponent(String(id ?? ''))}`, allowed);
  const banks = useCompanyBanks(allowed);
  const gl = useGlAccounts(allowed);
  const methods = useNames('payment-methods', allowed);
  const w = useFinWrite();
  const [act, setAct] = useState<ConfirmSpec>();
  const pe = usePrintExport({
    documents: [{ code: 'CONTRA_VOUCHER', label: 'Contra voucher' }],
    sourceResourceId: q.data?.transfer.id,
    sourceLabel: q.data ? docNo(q.data.document) : 'Contra voucher',
  });
  if (!allowed) return <Denied title="Contra voucher" />;
  return (
    <div className="space-y-5">
      <Loadable q={q}>
        {({ document: doc, transfer: t }) => {
          const st = doc.documentStatus;
          const mine = isMe(doc.createdByUserId ?? t.createdByUserId);
          const path = (a: string) => `${P.contra}/${encodeURIComponent(doc.id)}/${a}`;
          const body = (reason: string) => ({
            concurrencyStamp: doc.concurrencyStamp,
            reason: reason || null,
          });
          const canSubmit = st === 'Draft' && can(PERM.contra.prepare);
          const canApprove = st === 'Submitted' && can(PERM.contra.approve);
          const canCancel = !['Posted', 'Reversed', 'Cancelled'].includes(st) && can(PERM.contra.prepare);
          return (
            <>
              <DocumentHeader
                back={{ to: '/finance/contra-vouchers', label: 'Contra vouchers' }}
                title={`Contra voucher ${docNo(doc)}`}
                status={<StatusBadge s={st} />}
                print={pe.printButton}
                primary={
                  canSubmit
                    ? {
                        label: 'Submit',
                        onClick: () =>
                          setAct({
                            title: `Submit ${docNo(doc)} for approval`,
                            description: 'Another person then approves the transfer.',
                            confirm: 'Submit for approval',
                            path: path('submit'),
                            body,
                            done: 'Submitted for approval',
                            reason: 'optional',
                          }),
                      }
                    : canApprove && !mine
                      ? {
                          label: 'Approve',
                          onClick: () =>
                            setAct({
                              title: `Approve ${docNo(doc)}`,
                              description:
                                'Approving does not post to the ledger or move money. Posting is done by the accounts team after sign-off.',
                              confirm: 'Approve',
                              path: path('approve'),
                              body,
                              done: 'Approved',
                              reason: 'optional',
                            }),
                        }
                      : undefined
                }
                moreBusy={pe.busy}
                more={[
                  ...pe.menuItems,
                  canCancel && {
                    label: 'Cancel transfer',
                    danger: true,
                    onSelect: () =>
                      setAct({
                        title: `Cancel ${docNo(doc)}`,
                        description:
                          'A cancelled transfer cannot be used again. To change a transfer, cancel it and record a new one.',
                        confirm: 'Cancel transfer',
                        path: path('cancel'),
                        body,
                        done: 'Cancelled',
                        danger: true,
                        reason: 'optional',
                      }),
                  },
                ]}
              />
              {pe.node}
              {canApprove && mine ? <SodNote /> : null}
              <Card className="p-5">
                <DescriptionList
                  columns={3}
                  items={[
                    { label: 'From', value: banks.name(t.sourceCompanyBankAccountId) },
                    { label: 'To', value: banks.name(t.destinationCompanyBankAccountId) },
                    { label: 'Transfer type', value: words(t.transferType) },
                    { label: 'Transfer date', value: t.transferDate },
                    { label: 'Amount sent', value: <Money v={t.sourceAmount} cur={t.sourceCurrencyCode} /> },
                    {
                      label: 'Amount received',
                      value: <Money v={t.destinationAmount} cur={t.destinationCurrencyCode} />,
                    },
                    ...(t.sourceCurrencyCode !== t.destinationCurrencyCode
                      ? [{ label: 'Exchange rate', value: d(t.exchangeRate) }]
                      : []),
                    { label: 'Bank charges', value: <Money v={t.feeAmount} cur={t.sourceCurrencyCode} /> },
                    ...(Number(t.feeAmount) > 0
                      ? [{ label: 'Charges account', value: gl.name(t.feeGlAccountId) }]
                      : []),
                    { label: 'Payment method', value: t.paymentMethodId ? methods(t.paymentMethodId) : '—' },
                    { label: 'Reference', value: d(t.referenceNumber) },
                    { label: 'Evidence', value: d(t.evidenceReference) },
                    { label: 'Draft reference', value: doc.draftReference },
                    // BE-019: reasons the server now keeps.
                    ...(t.cancellationReason
                      ? [{ label: 'Cancellation reason', value: String(t.cancellationReason) }]
                      : []),
                    ...(t.reversalReason
                      ? [{ label: 'Reversal reason', value: String(t.reversalReason) }]
                      : []),
                    { label: 'Approval', value: words(doc.approvalStatus) },
                    { label: 'Posting', value: words(doc.postingStatus) },
                    { label: 'Created', value: dt(doc.createdAtUtc) },
                  ]}
                />
              </Card>
              <NotPostedNote what="This screen prepares, approves and cancels transfers." />
              <ConfirmDialog spec={act} onClose={() => setAct(undefined)} write={w} />
            </>
          );
        }}
      </Loadable>
    </div>
  );
}
