import { useNavigate, useParams } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { decisionIcon } from '@/shared/ui/DecisionButton';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { ComboboxField } from '@/shared/ui/Combobox';
import { DataTable } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { SelectField, TextField, TextareaField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { ListPage, optionViews } from '@/shared/ui/ListPage';
import { today } from '@/features/commercial/commercial-api';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { Loadable, Section, d, dt } from '@/features/ops-shared/ops-ui';
import { FIN, aed, useFinCan, useFinGet, useFinWrite, words } from './finance-api';
import { useNames } from './finance-ui';
import {
  PERM,
  P,
  cents,
  normaliseRefund,
  qs,
  type AdvanceRow,
  type PartyCredit,
  type RefundRow,
} from './accounts-d-api';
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
  useIsMe,
  type ConfirmSpec,
} from './accounts-d-ui';
import { PrintExportActions } from '@/features/documents/PrintButton';
import { actionsColumn } from '@/shared/ui/RowActions';

/**
 * Customer refunds (CSE:258-316, CRS) and vendor refunds (VSE:252-313, VRS): prepare, approve, cancel. The
 * list returns refund allocation rows; detail and actions use the refund document id, and the concurrency stamp
 * is the document's (CRS:223, VRS:218). `/post` moves money and is FIN-001: never called.
 */
type Side = 'customer' | 'vendor';

interface SideSpec {
  side: Side;
  title: string;
  one: string;
  route: '/finance/customer-refunds' | '/finance/vendor-refunds';
  path: string;
  perm: { view: string; prepare: string; approve: string };
  partyKey: 'customerId' | 'vendorId';
  party: string;
  advances: string;
  advancePerm: string;
  credits: string;
  creditPerm: string;
  /** Statuses approve / cancel start from (CRS:225, 428; VRS:220, 410). */
  approveFrom: string[];
  cancelFrom: (s: string) => boolean;
  /** The server blocks the preparer from approving (VRS:222); customer refunds have no such check (CRS:213-250). */
  sod: boolean;
  personLabel: string;
  accountLabel: string;
}

const SIDES: Record<Side, SideSpec> = {
  customer: {
    side: 'customer',
    title: 'Customer refunds',
    one: 'Customer refund',
    route: '/finance/customer-refunds',
    path: P.customerRefunds,
    perm: PERM.customerRefund,
    partyKey: 'customerId',
    party: 'Customer',
    advances: P.customerAdvances,
    advancePerm: PERM.customerAdvance,
    credits: `${FIN}/customer-credits`,
    creditPerm: PERM.customerCredits,
    approveFrom: ['Draft', 'Submitted'],
    cancelFrom: (s) => !['Posted', 'Reversed', 'Cancelled'].includes(s),
    // BE-006: the server refuses approval by the refund's creator (409).
    sod: true,
    personLabel: 'Paid to (name)',
    accountLabel: 'Their bank account (last digits)',
  },
  vendor: {
    side: 'vendor',
    title: 'Vendor refunds',
    one: 'Vendor refund',
    route: '/finance/vendor-refunds',
    path: P.vendorRefunds,
    perm: PERM.vendorRefund,
    partyKey: 'vendorId',
    party: 'Vendor',
    advances: P.vendorAdvances,
    advancePerm: PERM.vendorAdvance,
    credits: `${FIN}/supplier-credits`,
    creditPerm: PERM.supplierCredits,
    approveFrom: ['Draft'],
    cancelFrom: (s) => s === 'Draft' || s === 'Approved',
    sod: true,
    personLabel: 'Paid by (name)',
    accountLabel: 'Their bank account (last digits)',
  },
};

const STATUSES = ['Draft', 'Approved', 'Posted', 'Cancelled'];

export const CustomerRefundsPage = () => <RefundListPage side="customer" />;
export const VendorRefundsPage = () => <RefundListPage side="vendor" />;
export const CustomerRefundPage = () => <RefundPage side="customer" />;
export const VendorRefundPage = () => <RefundPage side="vendor" />;

function RefundListPage({ side }: { side: Side }) {
  const k = SIDES[side];
  const can = useFinCan();
  const navigate = useNavigate();
  const allowed = can(k.perm.view);
  const [f, setF] = useState({ party: '', status: '' });
  const [creating, setCreating] = useState(false);
  const banks = useCompanyBanks(allowed);
  const partyName = useNames(side === 'customer' ? 'customers' : 'vendors', allowed);
  const q = useFinGet<RefundRow[]>(`${k.path}?${qs({ [k.partyKey]: f.party, status: f.status })}`, allowed);
  if (!allowed) return <Denied title={k.title} />;
  const open = (id: string) =>
    side === 'customer'
      ? void navigate({ to: '/finance/customer-refunds/$id', params: { id } })
      : void navigate({ to: '/finance/vendor-refunds/$id', params: { id } });
  return (
    <>
      <ListPage
        title={k.title}
        crumbs={crumbs}
        description={
          side === 'customer'
            ? 'Refund a customer advance, security deposit or credit balance. Prepare and approve here; the money is paid only when the refund is posted after accountant sign-off.'
            : 'Record money a vendor returns from an advance or a credit balance. Prepare and approve here; it reaches the ledger only when posted after accountant sign-off.'
        }
        newLabel={`New ${k.one.toLowerCase()}`}
        onNew={can(k.perm.prepare) ? () => setCreating(true) : undefined}
        views={optionViews(k.title, [
          { value: '', label: 'All statuses' },
          ...STATUSES.map((s) => ({ value: s, label: s })),
        ])}
        view={f.status}
        onView={(v) => setF((o) => ({ ...o, status: v }))}
        filterCount={[f.party].filter(Boolean).length}
        onClearFilters={() => {
          setF((o) => ({ ...o, party: '' }));
        }}
        filters={
          <>
            <LookupPick
              label={k.party}
              spec={{ resource: side === 'customer' ? 'customers' : 'vendors', value: 'id' }}
              value={f.party}
              onChange={(v) => setF((o) => ({ ...o, party: v }))}
              allLabel={`All ${k.party.toLowerCase()}s`}
            />
          </>
        }
      >
        <DataTable
          caption={k.title}
          exportName={k.title}
          rows={q.data}
          loading={q.isPending}
          error={q.error}
          rowKey={(r) => r.id}
          onRowClick={(r) => open(r.refundDocumentId)}
          emptyTitle={`No ${k.title.toLowerCase()} found`}
          emptyDescription="Change the filters, or prepare a new refund."
          columns={[
            {
              key: 'p',
              header: k.party,
              cell: (r) => (
                <RowLink to={`${k.route}/${r.refundDocumentId}`}>
                  {partyName(side === 'customer' ? r.customerId : r.vendorId)}
                </RowLink>
              ),
            },
            { key: 'src', header: 'Refund of', cell: (r) => sourceLabel(r.sourceType) },
            {
              key: 'who',
              header: side === 'customer' ? 'Paid to' : 'Paid by',
              cell: (r) => d(side === 'customer' ? r.beneficiaryName : r.payerName),
              hideOnMobile: true,
            },
            {
              key: 'bank',
              header: 'Bank account',
              cell: (r) => banks.name(r.companyBankAccountId),
              hideOnMobile: true,
            },
            {
              key: 'amt',
              header: 'Amount',
              align: 'right',
              cell: (r) => <Money v={r.refundGrossAmount} cur={r.currencyCode} />,
            },
            { key: 'st', header: 'Status', cell: (r) => <StatusBadge s={r.status} /> },
            { key: 'c', header: 'Prepared', cell: (r) => dt(r.createdAtUtc), hideOnMobile: true },
            // No edit or delete endpoint for refunds; submit/approve/cancel stay on the detail page.
            actionsColumn<RefundRow>(
              (r) => `refund to ${partyName(side === 'customer' ? r.customerId : r.vendorId)}`,
              (r) => [{ kind: 'open', to: `${k.route}/$id`, params: { id: r.refundDocumentId } }],
            ),
          ]}
        />
      </ListPage>
      {creating ? (
        <RefundForm
          k={k}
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

const sourceLabel = (s: unknown) =>
  s === 'PartyCredit' ? 'Credit balance' : s === 'SecurityDeposit' ? 'Security deposit' : 'Advance';

interface SourceOption {
  value: string;
  label: string;
  hint?: string;
  sourceType: 'Advance' | 'SecurityDeposit' | 'PartyCredit';
  remaining: number;
  currency: string;
  taxable: boolean;
}

/** Advances and credit balances of one party that still have money left. */
function useSources(k: SideSpec, partyId: string, kind: 'advance' | 'credit') {
  const can = useFinCan();
  const adv = useFinGet<AdvanceRow[]>(
    `${k.advances}?${qs({ [k.partyKey]: partyId })}`,
    !!partyId && kind === 'advance' && can(k.advancePerm),
  );
  const cred = useFinGet<PartyCredit[]>(
    `${k.credits}?${qs({ [k.partyKey]: partyId })}`,
    !!partyId && kind === 'credit' && can(k.creditPerm),
  );
  const allowed = can(kind === 'advance' ? k.advancePerm : k.creditPerm);
  const options = useMemo<SourceOption[]>(
    () =>
      kind === 'advance'
        ? (adv.data ?? [])
            .filter((a) => Number(a.remainingAmount) > 0)
            .map((a) => ({
              value: a.id,
              label: `${words(a.advanceType)} of ${a.effectiveDate} · ${a.currencyCode} ${aed(a.remainingAmount)} left`,
              hint:
                a.restrictionScopeType !== 'None'
                  ? `Restricted to a ${words(a.restrictionScopeType)}`
                  : undefined,
              sourceType: a.advanceType === 'SecurityDeposit' ? 'SecurityDeposit' : 'Advance',
              remaining: Number(a.remainingAmount),
              currency: a.currencyCode,
              taxable: !!a.isTaxableAdvance,
            }))
        : (cred.data ?? [])
            .filter((c) => Number(c.remainingCreditAmount) > 0)
            .map((c) => ({
              value: c.id,
              label: `${words(c.sourceDocumentType)} credit of ${c.effectiveDate} · ${c.currencyCode} ${aed(c.remainingCreditAmount)} left`,
              sourceType: 'PartyCredit',
              remaining: Number(c.remainingCreditAmount),
              currency: c.currencyCode,
              taxable: false,
            })),
    [kind, adv.data, cred.data],
  );
  return { options, allowed, loading: (kind === 'advance' ? adv : cred).isFetching };
}

/** CreateCustomerRefundRequest (CSD:276-289) / CreateVendorRefundRequest (VSD:261-273). */
function RefundForm({
  k,
  onClose,
  onDone,
}: {
  k: SideSpec;
  onClose: () => void;
  onDone: (id: string) => void;
}) {
  const w = useFinWrite();
  const can = useFinCan();
  const banks = useCompanyBanks();
  const methods = useFinGet<{ id: string; code: string; name: string; isActive?: boolean }[]>(
    `${FIN}/payment-methods`,
    can(PERM.fundingAccounts),
  );
  const [h, setH] = useState({
    partyId: '',
    kind: 'advance' as 'advance' | 'credit',
    sourceRecordId: '',
    requestedAmount: '',
    companyBankAccountId: '',
    paymentMethodId: '',
    person: '',
    account: '',
    refundDate: today(),
    accountingDate: today(),
    reason: '',
    evidenceReference: '',
    reverseTax: false,
  });
  const [problem, setProblem] = useState<string>();
  const set = (key: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [key]: v }));
  const sources = useSources(k, h.partyId, h.kind);
  const src = sources.options.find((o) => o.value === h.sourceRecordId);
  const bankOpts = banks.options.filter((o) => !src || banks.get(o.value)?.currencyCode === src.currency);
  const submit = () => {
    const amt = Number(h.requestedAmount);
    const p = !h.partyId
      ? `Choose the ${k.party.toLowerCase()}.`
      : !src
        ? 'Choose what is being refunded.'
        : !(amt > 0)
          ? 'Enter an amount greater than zero.'
          : !h.reverseTax && cents(amt) > cents(src.remaining)
            ? `The amount is more than what is left (${src.currency} ${aed(src.remaining)}).`
            : !h.companyBankAccountId
              ? 'Choose the bank account.'
              : !h.paymentMethodId
                ? 'Choose the payment method.'
                : !h.person.trim()
                  ? `Enter who the money is ${k.side === 'customer' ? 'paid to' : 'received from'}.`
                  : !h.account.trim()
                    ? 'Enter their bank account (last digits only).'
                    : !h.reason.trim()
                      ? 'Write the reason for the refund.'
                      : undefined;
    setProblem(p);
    if (p || !src) return;
    const common = {
      [k.partyKey]: h.partyId,
      sourceType: src.sourceType,
      sourceRecordId: src.value,
      requestedAmount: amt,
      companyBankAccountId: h.companyBankAccountId,
      paymentMethodId: h.paymentMethodId,
      refundDate: h.refundDate,
      accountingDate: h.accountingDate,
      reason: h.reason.trim(),
      evidenceReference: nul(h.evidenceReference),
    };
    const body =
      k.side === 'customer'
        ? {
            ...common,
            beneficiaryName: h.person.trim(),
            beneficiaryAccountMasked: h.account.trim(),
            reverseTaxIfTaxableAdvance: src.taxable && h.reverseTax,
          }
        : { ...common, payerName: h.person.trim(), payerAccountMasked: h.account.trim() };
    w.mutate(
      { method: 'post', path: k.path, body },
      {
        onSuccess: (r) =>
          onDone(String((r as { document?: { id?: string } } | undefined)?.document?.id ?? '')),
      },
    );
  };
  return (
    <FormDialog
      open
      onClose={onClose}
      title={`New ${k.one.toLowerCase()}`}
      description={
        k.side === 'customer'
          ? 'The refund is paid only after it is approved and posted. Nothing leaves the bank from this screen.'
          : 'Another person approves it. It reaches the ledger only when posted after accountant sign-off.'
      }
      error={w.error}
      busy={w.isPending}
      submit="Create draft"
      onSubmit={submit}
    >
      <div className={formGrid}>
        <LookupPick
          label={k.party}
          required
          spec={{ resource: k.side === 'customer' ? 'customers' : 'vendors', value: 'id' }}
          value={h.partyId}
          onChange={(v) => setH((o) => ({ ...o, partyId: v, sourceRecordId: '', requestedAmount: '' }))}
        />
        <SelectField
          label="Refund of"
          value={h.kind}
          onChange={(e) =>
            setH((o) => ({
              ...o,
              kind: e.target.value as 'advance' | 'credit',
              sourceRecordId: '',
              requestedAmount: '',
            }))
          }
          options={[
            { value: 'advance', label: 'An advance or security deposit' },
            { value: 'credit', label: 'A credit balance' },
          ]}
        />
        <ComboboxField
          label={h.kind === 'advance' ? 'Advance' : 'Credit balance'}
          required
          options={sources.options}
          value={h.sourceRecordId}
          onChange={(v) => {
            const s = sources.options.find((o) => o.value === v);
            setH((o) => ({
              ...o,
              sourceRecordId: v,
              requestedAmount: s ? String(s.remaining) : o.requestedAmount,
              companyBankAccountId:
                s && banks.get(o.companyBankAccountId)?.currencyCode !== s.currency
                  ? ''
                  : o.companyBankAccountId,
              reverseTax: false,
            }));
          }}
          hint={
            !sources.allowed
              ? 'List unavailable for your account.'
              : !h.partyId
                ? `Choose the ${k.party.toLowerCase()} first.`
                : !sources.loading && !sources.options.length
                  ? `Nothing left to refund for this ${k.party.toLowerCase()}.`
                  : undefined
          }
        />
        <TextField
          label={`Amount${src ? ` (${src.currency})` : ''}`}
          required
          inputMode="decimal"
          value={h.requestedAmount}
          onChange={(e) => set('requestedAmount')(e.target.value)}
          hint={src ? `${src.currency} ${aed(src.remaining)} left` : undefined}
        />
        <ComboboxField
          label="Bank account"
          required
          options={bankOpts}
          value={h.companyBankAccountId}
          onChange={set('companyBankAccountId')}
          hint={src ? `Accounts in ${src.currency} only` : undefined}
        />
        <ComboboxField
          label="Payment method"
          required
          options={(methods.data ?? [])
            .filter((m) => m.isActive !== false)
            .map((m) => ({ value: m.id, label: `${m.code} · ${m.name}` }))}
          value={h.paymentMethodId}
          onChange={set('paymentMethodId')}
        />
        <TextField
          label={k.personLabel}
          required
          value={h.person}
          onChange={(e) => set('person')(e.target.value)}
        />
        <TextField
          label={k.accountLabel}
          required
          value={h.account}
          onChange={(e) => set('account')(e.target.value)}
          hint="Never the full number, for example ****4321."
        />
        <TextField
          label="Refund date"
          type="date"
          required
          value={h.refundDate}
          onChange={(e) => set('refundDate')(e.target.value)}
        />
        <TextField
          label="Accounting date"
          type="date"
          required
          value={h.accountingDate}
          onChange={(e) => set('accountingDate')(e.target.value)}
        />
        <TextField
          label="Evidence reference"
          value={h.evidenceReference}
          onChange={(e) => set('evidenceReference')(e.target.value)}
        />
      </div>
      {k.side === 'customer' && src?.taxable ? (
        <label className="flex items-start gap-2 text-body-s">
          <input
            type="checkbox"
            className="mt-1"
            checked={h.reverseTax}
            onChange={(e) => setH((o) => ({ ...o, reverseTax: e.target.checked }))}
          />
          <span>
            Also refund the VAT charged on this advance
            <span className="block text-fg-muted">
              The amount may then include the VAT still recorded on it.
            </span>
          </span>
        </label>
      ) : null}
      <TextareaField
        label="Reason"
        required
        value={h.reason}
        onChange={(e) => set('reason')(e.target.value)}
      />
      <Problem text={problem} />
    </FormDialog>
  );
}

function RefundPage({ side }: { side: Side }) {
  const k = SIDES[side];
  const { id } = useParams({ strict: false });
  const can = useFinCan();
  const isMe = useIsMe();
  const allowed = can(k.perm.view);
  const q = useFinGet<Record<string, unknown>>(`${k.path}/${encodeURIComponent(String(id ?? ''))}`, allowed);
  const banks = useCompanyBanks(allowed);
  const methods = useNames('payment-methods', allowed);
  const partyName = useNames(side === 'customer' ? 'customers' : 'vendors', allowed);
  const w = useFinWrite();
  const [act, setAct] = useState<ConfirmSpec>();
  if (!allowed) return <Denied title={k.one} />;
  return (
    <div className="space-y-5">
      <Loadable q={q}>
        {(raw) => {
          const { document: doc, allocation: a, approvals } = normaliseRefund(raw);
          const st = doc.documentStatus;
          const no = doc.internalDocumentNumber || doc.draftReference;
          const mine = isMe(doc.createdByUserId ?? a.createdByUserId);
          const path = (x: string) => `${k.path}/${encodeURIComponent(doc.id)}/${x}`;
          const body = (reason: string) => ({
            concurrencyStamp: doc.concurrencyStamp,
            reason: reason || null,
          });
          const canApprove = k.approveFrom.includes(st) && can(k.perm.approve);
          const canCancel = k.cancelFrom(st) && can(k.perm.prepare);
          return (
            <>
              <PageHeader
                title={`${k.one} ${no}`}
                crumbs={[...crumbs, { label: k.title, to: k.route }]}
                meta={<StatusBadge s={st} />}
                actions={
                  <div className="flex flex-wrap gap-2">
                    <PrintExportActions sourceLabel={no} />
                    {canApprove && !(k.sod && mine) ? (
                      <Button
                        icon={decisionIcon('approve')}
                        onClick={() =>
                          setAct({
                            title: `Approve ${no}`,
                            description:
                              'Approving does not pay or post anything. Posting is done by the accounts team after sign-off.',
                            confirm: 'Approve',
                            path: path('approve'),
                            body,
                            done: 'Approved',
                            reason: 'optional',
                            warning:
                              !k.sod && mine
                                ? 'You prepared this refund. Good practice is for another person to approve it — the server does not enforce this for customer refunds yet.'
                                : undefined,
                          })
                        }
                      >
                        Approve
                      </Button>
                    ) : null}
                    {canCancel ? (
                      <Button
                        variant="danger"
                        onClick={() =>
                          setAct({
                            title: `Cancel ${no}`,
                            description:
                              'A cancelled refund cannot be used again; the amount stays available.',
                            confirm: 'Cancel refund',
                            path: path('cancel'),
                            body,
                            done: 'Cancelled',
                            danger: true,
                            reason: 'optional',
                          })
                        }
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                }
              />
              {canApprove && k.sod && mine ? <SodNote /> : null}
              <Card className="p-5">
                <DescriptionList
                  columns={3}
                  items={[
                    {
                      label: k.party,
                      value: partyName(side === 'customer' ? a.customerId : a.vendorId),
                    },
                    { label: 'Refund of', value: sourceLabel(a.sourceType) },
                    {
                      label: side === 'customer' ? 'Paid to' : 'Paid by',
                      value: d(side === 'customer' ? a.beneficiaryName : a.payerName),
                    },
                    {
                      label: 'Their bank account',
                      value: d(side === 'customer' ? a.beneficiaryAccountMasked : a.payerAccountMasked),
                    },
                    { label: 'Bank account', value: banks.name(a.companyBankAccountId) },
                    { label: 'Payment method', value: methods(a.paymentMethodId) },
                    { label: 'Amount', value: <Money v={a.refundGrossAmount} cur={a.currencyCode} /> },
                    ...(Number(a.refundVatAmount)
                      ? [
                          {
                            label: 'Of which VAT',
                            value: <Money v={a.refundVatAmount} cur={a.currencyCode} />,
                          },
                        ]
                      : []),
                    { label: 'Amount (AED)', value: <Money v={a.refundAedAmount} cur="AED" /> },
                    { label: 'Accounting date', value: d(doc.accountingDate) },
                    { label: 'Approval', value: words(doc.approvalStatus) },
                    { label: 'Posting', value: words(doc.postingStatus) },
                    { label: 'Prepared', value: dt(doc.createdAtUtc ?? a.createdAtUtc) },
                  ]}
                />
              </Card>
              {side === 'customer' ? (
                <Section title="Approval history">
                  <Card>
                    <DataTable
                      caption="Approval history"
                      rows={approvals}
                      rowKey={(x) => x.id}
                      emptyTitle="No approval actions yet"
                      columns={[
                        { key: 'w', header: 'When', cell: (x) => dt(x.createdAtUtc) },
                        { key: 'a', header: 'Action', cell: (x) => words(x.action) },
                        { key: 'r', header: 'Reason', cell: (x) => d(x.reason) },
                      ]}
                    />
                  </Card>
                </Section>
              ) : null}
              <NotPostedNote what="This screen prepares, approves and cancels refunds; no money is paid from here." />
              <ConfirmDialog spec={act} onClose={() => setAct(undefined)} write={w} />
            </>
          );
        }}
      </Loadable>
    </div>
  );
}
