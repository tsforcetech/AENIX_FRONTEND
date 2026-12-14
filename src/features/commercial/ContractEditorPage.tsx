import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { DocumentForm, FormFooter, fullRow } from '@/shared/ui/DocumentForm';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { DateField, NumberedSection, ReadOnlyField, numberedForm } from '@/shared/ui/FormExtras';
import { PageHeader } from '@/shared/ui/PageHeader';
import { useDirty, useFormValidation } from '@/shared/ui/FormValidation';
import type { Rules } from '@/shared/ui/form-validation';
import { DOCUMENT_SHORTCUTS, ShortcutsButton } from '@/shared/ui/shortcuts';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { mutateNumbered, type Row } from '@/features/ops-shared/ops-ui';
import {
  COM,
  CURRENCY,
  addDays,
  comPath,
  money,
  today,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  words,
  type Paged,
  type Quotation,
} from './commercial-api';
import { CONTRACTS, type Contract } from './contract-api';
import { CustomerCard, useCustomerDetail } from './PricedLines';
import { CustomerPick } from './CustomerPick';
import { customerTermsDays, useCompanyCurrency } from './entry-defaults';

export type ContractEditorMode = { kind: 'new' } | { kind: 'quote' } | { kind: 'edit'; contract: Contract };

const num = (v: string) => (v.trim() === '' ? null : Number(v));
const str = (v: string) => v.trim() || null;

/** New contract (`/crm/contracts/new`, `?from=quotation` to start from a quotation). */
export function NewContractPage() {
  const can = useComCan();
  const search = useSearch({ strict: false }) as { from?: unknown };
  const fromQuote = search.from === 'quotation';
  const allowed = can('contract.manage') && (!fromQuote || can('quotation.view'));
  const title = fromQuote ? 'New contract from a quotation' : 'New contract';
  if (!allowed)
    return (
      <div>
        <PageHeader title={title} crumbs={[{ label: 'Customer contracts', to: '/crm/contracts' }]} />
        <StatusMessage kind="denied" title="You do not have permission to create contracts" />
      </div>
    );
  return <ContractEditor mode={fromQuote ? { kind: 'quote' } : { kind: 'new' }} />;
}

/** Edit a draft contract's header (`/crm/contracts/$id/edit`). */
export function EditContractPage() {
  const { id } = useParams({ strict: false });
  const cid = String(id ?? '');
  const can = useComCan();
  const q = useComGet<Contract>(comPath('contracts', cid), !!cid && can('contract.view'));
  const crumbs = [{ label: 'Customer contracts', to: '/crm/contracts' }];
  if (!can('contract.manage'))
    return (
      <div>
        <PageHeader title="Edit contract" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to change contracts" />
      </div>
    );
  if (q.error)
    return (
      <div>
        <PageHeader title="Edit contract" crumbs={crumbs} />
        <ErrorNote error={q.error} />
      </div>
    );
  const c = q.data;
  if (!c || c.id !== cid) return <StatusMessage kind="loading" title="Loading contract…" />;
  if (c.status !== 'Draft')
    return (
      <div>
        <PageHeader title={`Edit ${c.contractNumber}`} crumbs={crumbs} />
        <StatusMessage
          kind="empty"
          title="Only a draft contract can be changed"
          description="After activation, use an amendment or a renewal on the contract page."
        />
      </div>
    );
  return <ContractEditor key={c.concurrencyStamp} mode={{ kind: 'edit', contract: c }} />;
}

/**
 * The contract header as one document form (UX-008-B), used three ways:
 *  - new contract: POST /contracts (CreateContractRequest; services are added afterwards on the contract);
 *  - from a quotation: POST /contracts/from-quotation (CreateContractFromQuotationRequest);
 *  - edit a draft: PUT /contracts/{id} (UpdateContractRequest).
 * Sections: 1 Customer · 2 Details · 3 Storage and surcharges · 4 Terms and notes.
 */
function ContractEditor({ mode }: { mode: ContractEditorMode }) {
  const navigate = useNavigate();
  const write = useComWrite();
  const toast = useToast();
  const companyCurrency = useCompanyCurrency();
  const c = mode.kind === 'edit' ? mode.contract : undefined;
  const fromQuote = mode.kind === 'quote';
  const [f, setF] = useState<Record<string, string>>(() => ({
    quotationId: '',
    customerId: c?.customerId ?? '',
    currency: c?.currency ?? '',
    contractName: c?.contractName ?? '',
    effectiveFrom: c?.effectiveFrom?.slice(0, 10) ?? today(),
    effectiveTo: c?.effectiveTo?.slice(0, 10) ?? addDays(today(), 364),
    paymentTermsDays: c?.paymentTermsDays == null ? '' : String(c.paymentTermsDays),
    commercialTerms: c?.commercialTerms ?? '',
    contractDescription: c?.contractDescription ?? '',
    fuelSurchargePct: c?.fuelSurchargePct == null ? '' : String(c.fuelSurchargePct),
    minimumMonthlyStorage: c?.minimumMonthlyStorage == null ? '' : String(c.minimumMonthlyStorage),
    storageFreeDays: c?.storageFreeDays == null ? '' : String(c.storageFreeDays),
    remarks: c?.remarks ?? '',
  }));
  const [filledFor, setFilledFor] = useState(c?.customerId ?? '');
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const v = (k: string) => f[k] ?? '';
  const text = (k: string, label: string, extra: Record<string, unknown> = {}) => (
    <TextField
      label={label}
      name={k}
      value={v(k)}
      onChange={(e) => set(k)(e.target.value)}
      error={check.error(k)}
      {...extra}
    />
  );
  const currency = v('currency') || companyCurrency;

  // Approved or accepted quotations, for "from a quotation".
  const approved = useComGet<Paged<Quotation>>(
    withQuery(`${COM}/quotations`, { status: 'Approved', page: '1', pageSize: '100' }),
    fromQuote,
  );
  const accepted = useComGet<Paged<Quotation>>(
    withQuery(`${COM}/quotations`, { status: 'Accepted', page: '1', pageSize: '100' }),
    fromQuote,
  );
  const quotes = [...(accepted.data?.items ?? []), ...(approved.data?.items ?? [])].filter(
    (x, i, all) => all.findIndex((y) => y.id === x.id) === i,
  );
  const quote = quotes.find((x) => x.id === v('quotationId'));

  // A new contract takes the customer's payment terms (once per customer chosen).
  const customer = useCustomerDetail(mode.kind === 'new' ? v('customerId') : '', mode.kind === 'new');
  const cd = customer.data;
  if (cd && filledFor !== cd.id) {
    setFilledFor(cd.id);
    const days = customerTermsDays(cd);
    if (days != null) setF((x) => ({ ...x, paymentTermsDays: days }));
  }

  const cur = fromQuote ? (quote?.currency ?? '') : currency;

  // The form's checks (unchanged), per field so they show as you go and in the error summary (UX-008-A).
  const rules: Rules = {
    quotationId: fromQuote && !v('quotationId') && 'Choose the quotation.',
    customerId: mode.kind === 'new' && !v('customerId') && 'Choose the customer.',
    currency: !fromQuote && !currency && 'Choose the currency.',
    contractName: !v('contractName').trim() && 'Enter the contract name.',
    effectiveFrom: !v('effectiveFrom') && 'Enter the start date.',
    effectiveTo: !v('effectiveTo')
      ? 'Enter the end date.'
      : !!v('effectiveFrom') &&
        v('effectiveTo') < v('effectiveFrom') &&
        'The end date is before the start date.',
  };
  for (const [k, label] of [
    ['paymentTermsDays', 'Payment terms'],
    ['fuelSurchargePct', 'Fuel surcharge'],
    ['minimumMonthlyStorage', 'Minimum monthly storage charge'],
    ['storageFreeDays', 'Free storage days'],
  ] as const) {
    const n = num(v(k));
    rules[k] = n != null && !(n >= 0) && `${label}: enter a number of zero or more.`;
  }
  const check = useFormValidation(rules, { serverError: write.error });
  const dirty = useDirty(f);

  const save = () => {
    if (write.isPending) return;
    if (!check.validate()) return;
    const storage = {
      fuelSurchargePct: num(v('fuelSurchargePct')),
      minimumMonthlyStorage: num(v('minimumMonthlyStorage')),
      storageFreeDays: num(v('storageFreeDays')),
    };
    const header = {
      contractName: v('contractName').trim(),
      contractDescription: str(v('contractDescription')),
      currency,
      effectiveFrom: v('effectiveFrom'),
      effectiveTo: v('effectiveTo'),
      paymentTermsDays: num(v('paymentTermsDays')),
      commercialTerms: str(v('commercialTerms')),
      remarks: str(v('remarks')),
      ...storage,
    };
    const onSuccess = (r: Row | undefined) => {
      toast({ title: c ? 'Contract saved' : 'Contract saved as draft' });
      const id = c?.id ?? (r?.id ? String(r.id) : '');
      if (id) void navigate({ to: '/crm/contracts/$id', params: { id } });
    };
    if (c) {
      write.mutate(
        {
          method: 'put',
          path: comPath('contracts', c.id),
          body: { ...header, concurrencyStamp: c.concurrencyStamp },
        },
        { onSuccess },
      );
      return;
    }
    mutateNumbered(
      write,
      'CT',
      (n) =>
        fromQuote
          ? {
              method: 'post',
              path: `${CONTRACTS}/from-quotation`,
              body: {
                quotationId: v('quotationId'),
                contractNumber: n,
                contractName: header.contractName,
                effectiveFrom: header.effectiveFrom,
                effectiveTo: header.effectiveTo,
                ...storage,
              },
            }
          : {
              method: 'post',
              path: CONTRACTS,
              body: {
                contractNumber: n,
                customerId: v('customerId'),
                sourceQuotationId: null,
                sourceQuotationRevisionNumber: null,
                ...header,
                lines: null,
              },
            },
      { onSuccess },
    );
  };

  const title = c ? `Edit ${c.contractNumber}` : fromQuote ? 'New contract from a quotation' : 'New contract';
  const crumbs = [
    { label: 'Customer contracts', to: '/crm/contracts' },
    ...(c ? [{ label: c.contractNumber, to: `/crm/contracts/${c.id}` }] : []),
  ];
  const from = v('effectiveFrom') || today();
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        title={title}
        crumbs={crumbs}
        description={
          c
            ? 'Only a draft contract can be changed here. After activation, use an amendment.'
            : fromQuote
              ? 'Copies the customer, currency, payment terms and priced services of an approved or accepted quotation.'
              : 'Agree the period and terms here; add the service prices on the next screen, then activate it.'
        }
      />
      <DocumentForm
        aria-label={title}
        className={numberedForm}
        {...check.formProps}
        errorSummary={check.summary}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        footer={
          <div className="mt-5 space-y-3">
            {write.error && !check.items.length ? <ErrorNote error={write.error} /> : null}
            <FormFooter
              dirty={dirty && !write.isSuccess}
              saveDraft={{ label: c ? 'Save changes' : 'Save as draft', submit: true, busy: write.isPending }}
              cancel={c ? { to: '/crm/contracts/$id', params: { id: c.id } } : { to: '/crm/contracts' }}
              extra={<ShortcutsButton shortcuts={DOCUMENT_SHORTCUTS} />}
            />
          </div>
        }
      >
        <NumberedSection title="Customer">
          {fromQuote ? (
            <>
              <div className={fullRow}>
                <PickField
                  searchable
                  label="Quotation"
                  name="quotationId"
                  error={check.error('quotationId')}
                  required
                  placeholder={approved.isPending || accepted.isPending ? 'Loading…' : 'Type to search…'}
                  options={quotes.map((x) => ({
                    value: x.id,
                    label: `${x.quotationNumber} · ${x.customerName ?? x.customerCode ?? ''} · ${words(x.status)}`,
                  }))}
                  value={v('quotationId')}
                  onChange={set('quotationId')}
                  hint={
                    approved.data && accepted.data && quotes.length === 0
                      ? 'No approved or accepted quotations yet.'
                      : 'Approved or accepted quotations.'
                  }
                />
              </div>
              {quote ? (
                <div className={fullRow}>
                  <p className="rounded-lg bg-surface-muted px-3 py-2 text-body-s">
                    {quote.customerName ?? quote.customerCode} · {quote.lines?.length ?? 0} service(s) ·{' '}
                    {money(quote.subtotalAmount, quote.currency)} · {quote.paymentTermsDays ?? '—'} days to
                    pay
                  </p>
                </div>
              ) : null}
            </>
          ) : c ? (
            <ReadOnlyField
              label="Customer"
              value={[c.customerCode, c.customerName].filter(Boolean).join(' · ')}
              hint="The customer of a contract cannot be changed."
              className={fullRow}
            />
          ) : (
            <>
              <CustomerPick
                required
                value={v('customerId')}
                error={check.error('customerId')}
                onChange={set('customerId')}
              />
              {cd ? (
                <div className={fullRow}>
                  <CustomerCard c={cd} />
                </div>
              ) : null}
            </>
          )}
        </NumberedSection>

        <NumberedSection title="Details">
          {text('contractName', 'Contract name', {
            required: true,
            placeholder: 'e.g. Warehouse storage 2027',
            className: fullRow,
          })}
          <AutoNumberField label="Contract number" value={c?.contractNumber} />
          {fromQuote ? null : (
            <LookupPick
              label="Currency"
              name="currency"
              spec={CURRENCY}
              required
              value={currency}
              error={check.error('currency')}
              onChange={set('currency')}
            />
          )}
          <DateField
            label="Starts on"
            name="effectiveFrom"
            required
            value={v('effectiveFrom')}
            onChange={set('effectiveFrom')}
            error={check.error('effectiveFrom')}
          />
          <DateField
            label="Ends on"
            name="effectiveTo"
            required
            value={v('effectiveTo')}
            onChange={set('effectiveTo')}
            error={check.error('effectiveTo')}
            presetsLabel="Quick period"
            presets={[
              { label: '6 months', value: addDays(from, 182) },
              { label: '1 year', value: addDays(from, 364) },
              { label: '2 years', value: addDays(from, 729) },
            ]}
          />
          {fromQuote
            ? null
            : text('paymentTermsDays', 'Payment terms (days)', {
                inputMode: 'numeric',
                hint:
                  mode.kind === 'new'
                    ? 'Taken from the customer when you choose one; change if needed.'
                    : undefined,
              })}
        </NumberedSection>

        <NumberedSection
          title="Storage and surcharges"
          description="Leave blank where the contract has none."
        >
          {text('fuelSurchargePct', 'Fuel surcharge (%)', { inputMode: 'decimal' })}
          {text('minimumMonthlyStorage', `Monthly minimum${cur ? ` (${cur})` : ''}`, {
            inputMode: 'decimal',
            hint: 'The least storage charged in a month.',
          })}
          {text('storageFreeDays', 'Free storage days', { inputMode: 'numeric' })}
        </NumberedSection>

        {fromQuote ? null : (
          <NumberedSection title="Terms and notes">
            <TextareaField
              label="Terms and conditions"
              name="commercialTerms"
              rows={4}
              value={v('commercialTerms')}
              onChange={(e) => set('commercialTerms')(e.target.value)}
            />
            <TextareaField
              label="Description"
              name="contractDescription"
              rows={3}
              value={v('contractDescription')}
              onChange={(e) => set('contractDescription')(e.target.value)}
              hint="What the contract covers, for colleagues."
            />
            {text('remarks', 'Internal remarks')}
          </NumberedSection>
        )}
      </DocumentForm>
    </div>
  );
}
