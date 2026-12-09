import { useState } from 'react';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { mutateNumbered, type Row } from '@/features/ops-shared/ops-ui';
import {
  COM,
  CURRENCY,
  CUSTOMER,
  addDays,
  comPath,
  money,
  today,
  useComGet,
  useComWrite,
  withQuery,
  words,
  type Paged,
  type Quotation,
} from './commercial-api';
import { CONTRACTS, type Contract } from './contract-api';
import { CustomerCard, useCustomerDetail } from './PricedLines';

export type ContractDialogMode = { kind: 'new' } | { kind: 'quote' } | { kind: 'edit'; contract: Contract };

const num = (v: string) => (v.trim() === '' ? null : Number(v));
const str = (v: string) => v.trim() || null;

/**
 * The contract header as one plain form, used three ways:
 *  - new contract: POST /contracts (CreateContractRequest, lines added afterwards on the contract page);
 *  - from a quotation: POST /contracts/from-quotation (CreateContractFromQuotationRequest);
 *  - edit a draft: PUT /contracts/{id} (UpdateContractRequest).
 * Replaces the generated forms whose labels read "Fuel surcharge pct", "Contract description", etc.
 */
export function ContractHeaderDialog({
  mode,
  onClose,
  onDone,
}: {
  mode: ContractDialogMode;
  onClose: () => void;
  onDone?: (r: Row | undefined) => void;
}) {
  const write = useComWrite();
  const toast = useToast();
  const c = mode.kind === 'edit' ? mode.contract : undefined;
  const fromQuote = mode.kind === 'quote';
  const [f, setF] = useState<Record<string, string>>(() => ({
    quotationId: '',
    customerId: c?.customerId ?? '',
    currency: c?.currency ?? 'AED',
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
  const [problem, setProblem] = useState<string>();
  const [filledFor, setFilledFor] = useState(c?.customerId ?? '');
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const v = (k: string) => f[k] ?? '';
  const text = (k: string, label: string, extra: Record<string, unknown> = {}) => (
    <TextField label={label} value={v(k)} onChange={(e) => set(k)(e.target.value)} {...extra} />
  );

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
    const days = cd.paymentTermsDays ?? cd.creditDays;
    if (days != null) setF((x) => ({ ...x, paymentTermsDays: String(days) }));
  }

  const close = () => {
    write.reset();
    onClose();
  };
  const cur = fromQuote ? (quote?.currency ?? '') : v('currency');

  const save = () => {
    setProblem(undefined);
    if (fromQuote && !v('quotationId')) return setProblem('Choose the quotation.');
    if (mode.kind === 'new' && !v('customerId')) return setProblem('Choose the customer.');
    if (!fromQuote && !v('currency')) return setProblem('Choose the currency.');
    if (!v('contractName').trim()) return setProblem('Enter the contract name.');
    if (!v('effectiveFrom') || !v('effectiveTo')) return setProblem('Enter the start and end dates.');
    if (v('effectiveTo') < v('effectiveFrom')) return setProblem('The end date is before the start date.');
    for (const [k, label] of [
      ['paymentTermsDays', 'Payment terms'],
      ['fuelSurchargePct', 'Fuel surcharge'],
      ['minimumMonthlyStorage', 'Minimum monthly storage charge'],
      ['storageFreeDays', 'Free storage days'],
    ] as const) {
      const n = num(v(k));
      if (n != null && !(n >= 0)) return setProblem(`${label}: enter a number of zero or more.`);
    }
    const storage = {
      fuelSurchargePct: num(v('fuelSurchargePct')),
      minimumMonthlyStorage: num(v('minimumMonthlyStorage')),
      storageFreeDays: num(v('storageFreeDays')),
    };
    const header = {
      contractName: v('contractName').trim(),
      contractDescription: str(v('contractDescription')),
      currency: v('currency'),
      effectiveFrom: v('effectiveFrom'),
      effectiveTo: v('effectiveTo'),
      paymentTermsDays: num(v('paymentTermsDays')),
      commercialTerms: str(v('commercialTerms')),
      remarks: str(v('remarks')),
      ...storage,
    };
    const onSuccess = (r: Row | undefined) => {
      toast({ title: c ? 'Contract saved' : 'Contract created' });
      close();
      onDone?.(r);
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

  return (
    <Dialog
      open
      onClose={close}
      title={c ? `Edit ${c.contractNumber}` : fromQuote ? 'Contract from a quotation' : 'New contract'}
      description={
        c
          ? 'Only a draft contract can be changed here. After activation, use an amendment.'
          : fromQuote
            ? 'Copies the customer, currency, payment terms and priced services of an approved or accepted quotation.'
            : 'Agree the period and terms here; add the service prices on the next screen, then activate it.'
      }
      size="lg"
    >
      <form
        noValidate
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!write.isPending) save();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {fromQuote ? (
            <div className="space-y-2 sm:col-span-2">
              <PickField
                searchable
                label="Quotation"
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
                    : undefined
                }
              />
              {quote ? (
                <p className="rounded-lg bg-surface-muted px-3 py-2 text-body-s">
                  {quote.customerName ?? quote.customerCode} · {quote.lines?.length ?? 0} service(s) ·{' '}
                  {money(quote.subtotalAmount, quote.currency)} · {quote.paymentTermsDays ?? '—'} days to pay
                </p>
              ) : null}
            </div>
          ) : null}
          {mode.kind === 'new' ? (
            <div className="space-y-2 sm:col-span-2">
              <LookupPick
                label="Customer"
                spec={CUSTOMER}
                required
                value={v('customerId')}
                onChange={set('customerId')}
              />
              <CustomerCard c={cd} />
            </div>
          ) : null}
          {c ? (
            <p className="text-body-s sm:col-span-2">
              Customer: <span className="font-medium">{c.customerName ?? c.customerCode}</span>
            </p>
          ) : null}
          <div className="sm:col-span-2">
            {text('contractName', 'Contract name', {
              required: true,
              placeholder: 'e.g. Warehouse storage 2027',
            })}
          </div>
          {c ? null : <AutoNumberField label="Contract number" />}
          {fromQuote ? null : (
            <LookupPick
              label="Currency"
              spec={CURRENCY}
              required
              value={v('currency')}
              onChange={set('currency')}
            />
          )}
          {text('effectiveFrom', 'Starts on', { type: 'date', required: true })}
          <div className="space-y-1.5">
            {text('effectiveTo', 'Ends on', {
              type: 'date',
              required: true,
              error:
                v('effectiveTo') && v('effectiveTo') < v('effectiveFrom')
                  ? 'Before the start date.'
                  : undefined,
            })}
            <div className="flex flex-wrap gap-1" role="group" aria-label="Quick period">
              {[
                [182, '6 months'],
                [364, '1 year'],
                [729, '2 years'],
              ].map(([n, label]) => (
                <Button
                  key={label}
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => set('effectiveTo')(addDays(v('effectiveFrom') || today(), Number(n)))}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
          {fromQuote
            ? null
            : text('paymentTermsDays', 'Payment terms (days)', {
                inputMode: 'numeric',
                hint: mode.kind === 'new' ? 'Taken from the customer; change if needed.' : undefined,
              })}
        </div>

        <fieldset className="space-y-3">
          <legend className="text-body-s font-semibold">Storage and surcharges (optional)</legend>
          <div className="grid gap-4 sm:grid-cols-3">
            {text('fuelSurchargePct', 'Fuel surcharge (%)', { inputMode: 'decimal' })}
            {text('minimumMonthlyStorage', `Minimum monthly storage charge${cur ? ` (${cur})` : ''}`, {
              inputMode: 'decimal',
            })}
            {text('storageFreeDays', 'Free storage days', { inputMode: 'numeric' })}
          </div>
        </fieldset>

        {fromQuote ? null : (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextareaField
              label="Terms and conditions"
              rows={3}
              value={v('commercialTerms')}
              onChange={(e) => set('commercialTerms')(e.target.value)}
            />
            <TextareaField
              label="Description"
              rows={3}
              value={v('contractDescription')}
              onChange={(e) => set('contractDescription')(e.target.value)}
              hint="What the contract covers, for colleagues."
            />
            <div className="sm:col-span-2">{text('remarks', 'Internal remarks')}</div>
          </div>
        )}

        {problem ? (
          <p role="alert" className="text-body-s font-medium text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex gap-2">
          <Button type="submit" busy={write.isPending}>
            {c ? 'Save' : 'Create contract'}
          </Button>
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
