import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ComboOption } from '@/shared/ui/Combobox';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { FormFooter, TotalsPanel, formGridClass } from '@/shared/ui/DocumentForm';
import {
  FormErrorSummary,
  useDirty,
  useFormValidation,
  type FormValidation,
} from '@/shared/ui/FormValidation';
import { failing, type Rules } from '@/shared/ui/form-validation';
import { RemoveLineDialog } from '@/shared/ui/LineItems';
import { editLineLabel, errorsForLine, removeAt, replaceAt } from '@/shared/ui/line-items';
import { MarkOptional, SelectField, TextField, TextareaField } from '@/shared/ui/Field';
import { useLookup } from '@/features/master-data/master-api';
import { ErrorNote } from '@/features/master-data/master-ui';
import type { LookupSpec } from '@/features/master-data/registry';
import {
  LineGrid,
  LookupPick,
  checkLines,
  toLines,
  type GridCol,
  type GridValue,
} from '@/features/ops-shared/LineGrid';
import { today } from '@/features/commercial/commercial-api';
import { FIN, aed, useFinCan, useFinGet, useFinWrite } from './finance-api';
import { KINDS, type DocDetail, type DocKind, type FinLine } from './docs-api';
import { InvoiceExtraFields } from './InvoiceExtraFields';
import {
  createExtras,
  extrasOf,
  servicePeriodProblem,
  updateExtras,
  type InvoiceExtras,
} from './invoice-extras';

const CUSTOMER: LookupSpec = { resource: 'customers', value: 'id' };
const VENDOR: LookupSpec = { resource: 'vendors', value: 'id' };
const CURRENCY: LookupSpec = { resource: 'currencies', value: 'isoCode' };

/** Picker options from a master lookup. */
/**
 * A picked service's defaults for an invoice line: description, unit and rate (selling price on sales,
 * standard cost on purchases). Only empty cells are filled for text; the rate is refreshed. All stay editable.
 */
function useServiceDefaults(rate: 'standardSellingPrice' | 'standardCost') {
  const q = useLookup('services', 'id', true);
  return useMemo(() => {
    const by = new Map((q.data?.rows ?? []).map((r) => [String(r.id), r]));
    return (id: string, row: GridValue): Partial<GridValue> => {
      const sv = by.get(id);
      if (!sv) return {};
      const out: Partial<GridValue> = {};
      const price = sv[rate];
      if (typeof price === 'number' && Number.isFinite(price)) out.unitRate = String(price);
      if (!row.description?.trim() && typeof sv.name === 'string') out.description = sv.name;
      if (!row.uomCode && typeof sv.uomCode === 'string') out.uomCode = sv.uomCode;
      if (!row.vat && sv.vatTypeId && sv.vatRateId)
        out.vat = `${String(sv.vatTypeId)}|${String(sv.vatRateId)}`;
      return out;
    };
  }, [q.data, rate]);
}

export function useOpts(resource: string, value = 'id', enabled = true): ComboOption[] {
  const q = useLookup(resource, value, enabled);
  return useMemo(
    () => (q.data?.options ?? []).filter((o) => !o.inactive).map((o) => ({ value: o.value, label: o.label })),
    [q.data],
  );
}

interface VatRate {
  id: string;
  code: string;
  name: string;
  percentage: number;
  vatTypeId: string;
  isActive: boolean;
}

/** One VAT pick per line: "type|rate", labelled "Type — Rate (5%)" (vat-types + vat-rates, tax.config.view). */
export function useVatOpts(): ComboOption[] {
  const types = useLookup('vat-types', 'id', true);
  const rates = useFinGet<VatRate[]>('/api/v1/master/vat-rates');
  return useMemo(() => {
    const tn = new Map((types.data?.options ?? []).map((o) => [o.value, o.label]));
    return (rates.data ?? [])
      .filter((r) => r.isActive)
      .map((r) => ({
        value: `${r.vatTypeId}|${r.id}`,
        label: `${tn.get(r.vatTypeId) ?? 'VAT'} — ${r.name} (${r.percentage}%)`,
        keywords: r.code,
      }));
  }, [types.data, rates.data]);
}

export const vatPair = (v: string | undefined) => {
  const [t, r] = (v ?? '').split('|');
  return { vatTypeId: t || null, vatRateId: r || null };
};
const num = (v: unknown) => (v == null ? '' : String(v));
const nul = (v: string) => (v.trim() ? v.trim() : null);

function Shell({
  open,
  title,
  description,
  onClose,
  error,
  busy,
  submit,
  onSubmit,
  andSubmit,
  validation,
  dirty = false,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  error: unknown;
  busy: boolean;
  submit: string;
  onSubmit: () => void;
  /** "Save and submit": create the draft, then submit it (only where the user may submit). */
  andSubmit?: { label: string; busy: boolean; onClick: () => void };
  /** Validation as you go and the error summary (UX-008-A). */
  validation?: FormValidation;
  /** Unsaved changes: Cancel, Esc and the close button ask "Discard changes?" first. */
  dirty?: boolean;
  children: ReactNode;
}) {
  const formId = useId();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="xl"
      dirty={dirty}
      footer={
        <FormFooter
          plain
          sticky={false}
          dirty={dirty}
          // Every save here keeps the document a draft: Ctrl/⌘+S runs it.
          saveDraft={{
            label: submit,
            submit: true,
            form: formId,
            busy: busy && !andSubmit?.busy,
            disabled: busy,
          }}
          primary={
            andSubmit
              ? {
                  label: andSubmit.label,
                  busy: andSubmit.busy,
                  disabled: busy,
                  onClick: () => {
                    if (!busy) andSubmit.onClick();
                  },
                }
              : undefined
          }
          cancel={{ onClick: onClose }}
        />
      }
    >
      <form
        id={formId}
        noValidate
        className="doc-form space-y-5"
        {...validation?.formProps}
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) onSubmit();
        }}
      >
        {validation ? <FormErrorSummary {...validation.summary} /> : null}
        <MarkOptional>{children}</MarkOptional>
        {error && !validation?.items.length ? <ErrorNote error={error} /> : null}
      </form>
    </Dialog>
  );
}

/**
 * The form's checks as validation rules: header rules by field name, and each line's first problem
 * (the grid's own check) as `lines.<i>` so the summary link goes to that line.
 */
function useDocValidation(header: Rules, lineErrors: Record<number, string>, serverError: unknown) {
  const rules: Rules = { ...header };
  for (const [i, m] of Object.entries(lineErrors)) rules[`lines.${i}`] = `Line ${Number(i) + 1}: ${m}`;
  return useFormValidation(rules, { serverError });
}

/** The first failing header rule (the line editor shows one message at a time). */
const firstProblem = (rules: Rules) => Object.values(failing(rules))[0];

/** Header fields on the two-column form grid (UX-008-A). */
const grid = formGridClass;

function Problem({ text }: { text?: string }) {
  return text ? (
    <p role="alert" className="text-body-s text-danger">
      {text}
    </p>
  ) : null;
}

/** Line amount before VAT: quantity × rate − discount (what the user typed; blank when incomplete). */
const lineNet = (r: GridValue) => {
  const n = Number(r.quantity || 0) * Number(r.unitRate || 0) - Number(r.discountAmount || 0);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Totals under the lines (UX-002-C): sub total and discount from what is typed; VAT is worked out by
 * the server from each line's VAT rate and the "prices include VAT" choice, so it is not estimated here.
 */
function Totals({ rows, currency }: { rows: GridValue[]; currency: string }) {
  let gross = 0;
  let discount = 0;
  for (const r of rows) {
    const g = Number(r.quantity || 0) * Number(r.unitRate || 0);
    const dsc = Number(r.discountAmount || 0);
    if (Number.isFinite(g)) gross += g;
    if (Number.isFinite(dsc)) discount += dsc;
  }
  const cur = currency || 'AED';
  return (
    <TotalsPanel
      rows={[
        { label: 'Sub total', value: aed(gross) },
        ...(discount ? [{ label: 'Discount', value: `− ${aed(discount)}` }] : []),
        { label: 'VAT', value: 'Calculated when saved', muted: true },
        { label: `Total before VAT (${cur})`, value: aed(gross - discount), total: true },
      ]}
      note="The server works out VAT and the final amounts when you save."
    />
  );
}

export interface FormProps {
  open: boolean;
  onClose: () => void;
  /** Edit an existing draft; omitted for a new document. */
  edit?: DocDetail;
  onDone: (id: string, outcome?: SaveOutcome) => void;
  /** Change one line of the draft (pencil / bin on the detail page); the full line set is sent. */
  line?: LineChange;
}

export interface LineChange {
  mode: 'edit' | 'remove';
  /** 0-based index into the draft's lines. */
  index: number;
}

/**
 * One-line editor (edit) or confirmation (remove) on top of a draft's full-line-set update
 * (UpdateSalesInvoiceDraftRequest / UpdatePurchaseInvoiceDraftRequest / UpdateJournalVoucherRequest).
 * The header fields are sent unchanged; only PUT on the draft is used — never post or reverse.
 */
function LineChangeShell({
  change,
  noun,
  name,
  rows,
  setRows,
  cols,
  errors,
  problem,
  busy,
  error,
  onClose,
  submit,
}: {
  change: LineChange;
  noun: string;
  name: (r: GridValue) => string;
  rows: GridValue[];
  setRows: (r: GridValue[]) => void;
  cols: GridCol[];
  errors: Record<number, string>;
  problem?: string;
  busy: boolean;
  error: unknown;
  onClose: () => void;
  submit: (rows: GridValue[]) => void;
}) {
  const i = change.index;
  const row = rows[i];
  if (!row) return null;
  if (change.mode === 'remove') {
    // Errors are keyed by the remaining lines; report them by the line number the user sees.
    const first = Object.entries(errors)[0];
    const other = first ? Number(first[0]) + (Number(first[0]) >= i ? 1 : 0) + 1 : 0;
    return (
      <RemoveLineDialog
        name={name(row)}
        noun={noun}
        detail="The draft is saved without this line and its totals are worked out again."
        pending={busy}
        error={error}
        problem={
          first
            ? `Line ${other} needs fixing first: ${first[1]} Edit that line, then remove this one.`
            : problem
        }
        onClose={onClose}
        onConfirm={() => submit(removeAt(rows, i))}
      />
    );
  }
  const elsewhere = Object.entries(errors).find(([k]) => Number(k) !== i);
  return (
    <Shell
      open
      onClose={onClose}
      title={editLineLabel(i + 1, name(row))}
      description="Change this line and save. The other lines and the document details stay as they are."
      error={error}
      busy={busy}
      submit="Save line"
      onSubmit={() => submit(rows)}
    >
      <LineGrid
        caption={`Line ${i + 1}`}
        cols={cols}
        rows={[row]}
        fixed
        errors={errorsForLine(errors, i)}
        onChange={(r) => setRows(replaceAt(rows, i, r[0] ?? row))}
      />
      <Problem
        text={elsewhere ? `Line ${Number(elsewhere[0]) + 1} also needs fixing: ${elsewhere[1]}` : problem}
      />
    </Shell>
  );
}

export type SaveOutcome = 'submitted' | 'not-submitted';

/**
 * Create or update a draft. "Save and submit" (new documents, with the submit permission) creates the
 * draft, then POSTs …/{id}/submit with the returned concurrency stamp — the same call as the Submit button
 * on the document. Never post or reverse (FIN-001).
 */
function useSave(
  kind: DocKind,
  edit: DocDetail | undefined,
  onDone: (id: string, outcome?: SaveOutcome) => void,
) {
  const w = useFinWrite();
  const can = useFinCan();
  const then = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const save = (body: Record<string, unknown>, createPath = KINDS[kind].path) => {
    const andSubmit = then.current && !edit;
    then.current = false;
    setSubmitting(andSubmit);
    w.mutate(
      edit
        ? { method: 'put', path: `${KINDS[kind].path}/${encodeURIComponent(edit.document.id)}`, body }
        : { method: 'post', path: createPath, body },
      {
        onSuccess: (r) => {
          const res =
            (r as
              | {
                  document?: { id: string; concurrencyStamp?: string };
                  header?: { id: string; concurrencyStamp?: string };
                }
              | undefined) ?? {};
          const doc = res.document ?? res.header;
          const id = doc?.id ?? edit?.document.id ?? '';
          if (!andSubmit || !id) {
            onDone(id);
            return;
          }
          w.mutate(
            {
              method: 'post',
              path: `${KINDS[kind].path}/${encodeURIComponent(id)}/submit`,
              body: { concurrencyStamp: doc?.concurrencyStamp ?? null, reason: null },
            },
            {
              onSuccess: () => onDone(id, 'submitted'),
              onError: () => onDone(id, 'not-submitted'),
            },
          );
        },
      },
    );
  };
  /** The footer's "Save and submit" for a form whose submit function is `run`. */
  const andSubmit =
    !edit && can(KINDS[kind].perm.submit)
      ? (run: () => void) => ({
          label: 'Save and submit',
          busy: w.isPending && submitting,
          onClick: () => {
            // Read by `save` (possibly after an async step such as reading a file); a plain save clears it.
            then.current = true;
            run();
          },
        })
      : undefined;
  /** The plain "Save as draft" / "Save changes". */
  const plain = (run: () => void) => () => {
    then.current = false;
    run();
  };
  return { save, w, andSubmit, plain };
}

/* ---------------- Sales invoice (direct) ---------------- */

const SI_MODES = ['Direct', 'AdvanceDeferred'] as const;

export function SalesInvoiceForm({ open, onClose, edit, onDone, line }: FormProps) {
  const d = edit?.document;
  const { save, w, andSubmit, plain } = useSave('sales-invoices', edit, onDone);
  const vat = useVatOpts();
  const services = useOpts('services');
  const serviceDefaults = useServiceDefaults('standardSellingPrice');
  const uoms = useOpts('uoms', 'code');
  const [h, setH] = useState({
    customerId: d?.customerId ?? '',
    invoiceMode: 'Direct',
    invoiceDate: d?.accountingDate ?? today(),
    accountingDate: d?.accountingDate ?? today(),
    taxDate: d?.taxDate ?? today(),
    dueDate: d?.dueDate ?? '',
    transactionCurrencyCode: d?.transactionCurrencyCode ?? 'AED',
    isTaxInclusive: d?.isTaxInclusive ? 'yes' : 'no',
    reason: d?.directExpenseReason ?? '',
    evidenceReference: d?.originalEvidenceFileName ?? '',
  });
  // INVOICE-001: service period, contact, branch, remittance bank, project (BE-155–158, BE-164).
  const savedExtras = useMemo(() => extrasOf(d), [d]);
  const [x, setX] = useState<InvoiceExtras>(savedExtras);
  const cols: GridCol[] = [
    {
      key: 'serviceId',
      label: 'Service',
      kind: 'pick',
      options: services,
      width: '14%',
      onPick: serviceDefaults,
    },
    { key: 'description', label: 'Description', required: true, width: '16%' },
    { key: 'quantity', label: 'Qty', kind: 'number', required: true, width: '7%' },
    { key: 'uomCode', label: 'Unit', kind: 'pick', options: uoms, required: true, width: '9%' },
    { key: 'unitRate', label: 'Rate', kind: 'number', required: true, width: '9%' },
    {
      key: 'discountAmount',
      label: 'Discount',
      kind: 'number',
      width: '8%',
      hint: '0 or 10%',
      percentOf: (r) => Number(r.quantity || 0) * Number(r.unitRate || 0),
    },
    { key: 'vat', label: 'VAT', kind: 'pick', options: vat, required: true, width: '18%' },
    { key: 'servicePeriodFrom', label: 'Period from', kind: 'date', width: '9%', minWidth: '8.5rem' },
    { key: 'servicePeriodTo', label: 'Period to', kind: 'date', width: '9%', minWidth: '8.5rem' },
  ];
  const blank: GridValue = {
    serviceId: '',
    description: '',
    quantity: '1',
    uomCode: '',
    unitRate: '',
    discountAmount: '0',
    vat: '',
    servicePeriodFrom: '',
    servicePeriodTo: '',
  };
  const [rows, setRows] = useState<GridValue[]>(
    edit?.lines.length
      ? edit.lines.map((l: FinLine) => ({
          serviceId: l.serviceId ?? '',
          description: l.description,
          quantity: num(l.quantity),
          uomCode: l.uomCode,
          unitRate: num(l.unitRate),
          discountAmount: num(l.discountAmount),
          vat: l.vatTypeId && l.vatRateId ? `${l.vatTypeId}|${l.vatRateId}` : '',
          servicePeriodFrom: String(l.servicePeriodFrom ?? '').slice(0, 10),
          servicePeriodTo: String(l.servicePeriodTo ?? '').slice(0, 10),
          billingChargeId: String(l.billingChargeId ?? ''),
          billingReservationId: String(l.billingReservationId ?? ''),
        }))
      : [{ ...blank }],
  );
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));
  // The form's checks (unchanged), per field: shown as you go and in the error summary.
  const rules = (rs: GridValue[]): Rules => ({
    customerId: !edit && !h.customerId && 'Choose the customer.',
    reason: !edit && !h.reason.trim() && 'Give the reason for this invoice.',
    evidenceReference:
      !edit &&
      !h.evidenceReference.trim() &&
      'Give the evidence reference (contract, order, job or signed document).',
    transactionCurrencyCode: !h.transactionCurrencyCode && 'Choose the currency.',
    servicePeriodTo: servicePeriodProblem(x.servicePeriodFrom, x.servicePeriodTo),
    lines:
      (rs.some((r) => Number(r.unitRate) < 0) && 'Rates cannot be negative.') ||
      rs
        .map((r, i) => {
          const p = servicePeriodProblem(r.servicePeriodFrom ?? '', r.servicePeriodTo ?? '');
          return p ? `Line ${i + 1}: ${p}` : '';
        })
        .find(Boolean) ||
      false,
  });
  const v = useDocValidation(rules(rows), checkLines(rows, cols, ['quantity']), w.error);
  const dirty = useDirty({ h, rows, x });
  const submit = (rs: GridValue[] = rows) => {
    const errs = checkLines(rs, cols, ['quantity']);
    setErrors(errs);
    const p = firstProblem(rules(rs));
    setProblem(p);
    v.validate();
    if (p || Object.keys(errs).length) return;
    const lines = toLines(
      rs,
      cols.filter((c) => c.key !== 'vat'),
    ).map((l, i) => ({
      ...l,
      discountAmount: l.discountAmount ?? 0,
      ...vatPair(rs[i]?.vat),
      ...(rs[i]?.billingChargeId
        ? {
            billingChargeId: rs[i]?.billingChargeId,
            billingReservationId: rs[i]?.billingReservationId || null,
          }
        : {}),
    }));
    const isTaxInclusive = h.isTaxInclusive === 'yes';
    save(
      edit
        ? {
            concurrencyStamp: edit.document.concurrencyStamp,
            accountingDate: h.accountingDate,
            taxDate: h.taxDate,
            dueDate: nul(h.dueDate),
            isTaxInclusive,
            lines,
            ...updateExtras(savedExtras, x),
          }
        : {
            customerId: h.customerId,
            billToCustomerId: null,
            invoiceMode: h.invoiceMode,
            originalInvoiceId: null,
            milestoneId: null,
            contractId: null,
            salesOrderId: null,
            jobId: null,
            invoiceDate: h.invoiceDate,
            accountingDate: h.accountingDate,
            taxDate: h.taxDate,
            dateOfSupply: null,
            dueDate: nul(h.dueDate),
            paymentTermsId: null,
            transactionCurrencyCode: h.transactionCurrencyCode,
            isTaxInclusive,
            reason: h.reason.trim(),
            evidenceReference: h.evidenceReference.trim(),
            lines,
            ...createExtras(x),
          },
      `${FIN}/sales-invoices/direct-or-milestone`,
    );
  };
  if (line && edit)
    return (
      <LineChangeShell
        change={line}
        noun="draft sales invoice"
        name={(r) => r.description ?? ''}
        rows={rows}
        setRows={setRows}
        cols={cols}
        errors={errors}
        problem={problem}
        busy={w.isPending}
        error={w.error}
        onClose={onClose}
        submit={(rs) => void submit(rs)}
      />
    );
  return (
    <Shell
      open={open}
      onClose={onClose}
      title={edit ? `Edit ${edit.document.draftReference}` : 'New sales invoice'}
      description={
        edit
          ? 'Saving returns the invoice to Draft for approval again. Customer and currency cannot change.'
          : 'A direct invoice billed from a contract, order, job or signed document. Invoices from the billing workbench are prepared there.'
      }
      error={w.error}
      busy={w.isPending}
      submit={edit ? 'Save changes' : 'Save as draft'}
      onSubmit={plain(() => submit())}
      andSubmit={andSubmit?.(() => submit())}
      validation={v}
      dirty={dirty}
    >
      <div className={grid}>
        {edit ? null : (
          <>
            <LookupPick
              label="Customer"
              name="customerId"
              required
              spec={CUSTOMER}
              value={h.customerId}
              error={v.error('customerId')}
              onChange={(id) => {
                set('customerId')(id);
                // Contact and project belong to the customer.
                setX((o) => ({ ...o, customerContactId: '', customerProjectId: '' }));
              }}
            />
            <SelectField
              label="Invoice type"
              value={h.invoiceMode}
              onChange={(e) => set('invoiceMode')(e.target.value)}
              options={SI_MODES.map((m) => ({
                value: m,
                label: m === 'Direct' ? 'Direct (service delivered)' : 'Advance (revenue deferred)',
              }))}
            />
            <AutoNumberField label="Invoice number" />
            <LookupPick
              label="Currency"
              name="transactionCurrencyCode"
              required
              spec={CURRENCY}
              value={h.transactionCurrencyCode}
              error={v.error('transactionCurrencyCode')}
              onChange={set('transactionCurrencyCode')}
            />
            <TextField
              label="Invoice date"
              type="date"
              required
              value={h.invoiceDate}
              onChange={(e) => set('invoiceDate')(e.target.value)}
            />
          </>
        )}
        <TextField
          label="Accounting date"
          type="date"
          required
          value={h.accountingDate}
          onChange={(e) => set('accountingDate')(e.target.value)}
        />
        <TextField
          label="Tax date"
          type="date"
          required
          value={h.taxDate}
          onChange={(e) => set('taxDate')(e.target.value)}
        />
        <TextField
          label="Due date"
          type="date"
          value={h.dueDate}
          onChange={(e) => set('dueDate')(e.target.value)}
          hint="Blank = invoice date"
        />
        <SelectField
          label="Prices include VAT"
          value={h.isTaxInclusive}
          onChange={(e) => set('isTaxInclusive')(e.target.value)}
          options={[
            { value: 'no', label: 'No — VAT is added' },
            { value: 'yes', label: 'Yes — VAT is included' },
          ]}
        />
        {edit ? null : (
          <>
            <TextField
              label="Evidence reference"
              name="evidenceReference"
              error={v.error('evidenceReference')}
              required
              value={h.evidenceReference}
              onChange={(e) => set('evidenceReference')(e.target.value)}
              hint="Contract, PO, job or document number"
            />
            <TextField
              label="Reason"
              name="reason"
              error={v.error('reason')}
              required
              value={h.reason}
              onChange={(e) => set('reason')(e.target.value)}
            />
          </>
        )}
        <InvoiceExtraFields
          customerId={edit?.document.customerId ?? h.customerId}
          currency={h.transactionCurrencyCode}
          value={x}
          onChange={setX}
          error={v.error}
        />
      </div>
      <h3 className="border-t border-border-subtle pt-5 text-body font-semibold">Item table</h3>
      <LineGrid
        caption="Invoice lines"
        cols={cols}
        rows={rows}
        blank={blank}
        errors={errors}
        listErrors={false}
        onChange={setRows}
        addLabel="Add new row"
        amount={(r) => aed(lineNet(r))}
        minWidth={1040}
      />
      <Totals rows={rows} currency={h.transactionCurrencyCode} />
    </Shell>
  );
}

/* ---------------- Purchase invoice (intake) ---------------- */

const readFile = (f: File) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] ?? '');
    r.onerror = () => rej(r.error);
    r.readAsDataURL(f);
  });

export function PurchaseInvoiceForm({ open, onClose, edit, onDone, line }: FormProps) {
  const d = edit?.document;
  const can = useFinCan();
  const { save, w, andSubmit, plain } = useSave('purchase-invoices', edit, onDone);
  const vat = useVatOpts();
  const services = useOpts('services');
  const serviceDefaults = useServiceDefaults('standardCost');
  const uoms = useOpts('uoms', 'code');
  const centres = useOpts('cost-centres', 'id', can('finance.invoice.view'));
  const [file, setFile] = useState<File>();
  const [h, setH] = useState({
    vendorId: d?.vendorId ?? '',
    supplierExternalInvoiceRef: d?.supplierExternalInvoiceRef ?? '',
    supplierInvoiceDate: d?.supplierInvoiceDate ?? today(),
    receivedDate: d?.receivedDate ?? today(),
    accountingDate: d?.accountingDate ?? today(),
    taxDate: d?.taxDate ?? today(),
    dueDate: d?.dueDate ?? '',
    transactionCurrencyCode: d?.transactionCurrencyCode ?? 'AED',
    isTaxInclusive: d?.isTaxInclusive ? 'yes' : 'no',
    isReverseCharge: d?.isReverseCharge ? 'yes' : 'no',
    nonPo: d ? (d.isNonPoDirectExpense ? 'yes' : 'no') : 'yes',
    directExpenseReason: d?.directExpenseReason ?? '',
  });
  const cols: GridCol[] = [
    {
      key: 'classification',
      label: 'Type',
      kind: 'pick',
      required: true,
      options: ['Service', 'Expense', 'Asset'].map((v) => ({ value: v, label: v })),
      width: '9%',
    },
    {
      key: 'serviceId',
      label: 'Service',
      kind: 'pick',
      options: services,
      width: '13%',
      onPick: serviceDefaults,
    },
    { key: 'description', label: 'Description', required: true, width: '16%' },
    { key: 'quantity', label: 'Qty', kind: 'number', required: true, width: '6%' },
    { key: 'uomCode', label: 'Unit', kind: 'pick', options: uoms, required: true, width: '8%' },
    { key: 'unitRate', label: 'Rate', kind: 'number', required: true, width: '8%' },
    {
      key: 'discountAmount',
      label: 'Discount',
      kind: 'number',
      width: '7%',
      hint: '0 or 10%',
      percentOf: (r) => Number(r.quantity || 0) * Number(r.unitRate || 0),
    },
    { key: 'vat', label: 'VAT', kind: 'pick', options: vat, required: true, width: '19%' },
    { key: 'costCentreId', label: 'Cost centre', kind: 'pick', options: centres, width: '12%' },
  ];
  const blank: GridValue = {
    classification: 'Service',
    serviceId: '',
    description: '',
    quantity: '1',
    uomCode: '',
    unitRate: '',
    discountAmount: '0',
    vat: '',
    costCentreId: '',
  };
  const keep = ['externalSupplierLineRef', 'purchaseOrderId', 'purchaseOrderLineId', 'jobId'];
  const [rows, setRows] = useState<GridValue[]>(
    edit?.lines.length
      ? edit.lines.map((l) => ({
          classification: l.classification ?? 'Service',
          serviceId: l.serviceId ?? '',
          description: l.description,
          quantity: num(l.quantity),
          uomCode: l.uomCode,
          unitRate: num(l.unitRate),
          discountAmount: num(l.discountAmount),
          vat: l.vatTypeId && l.vatRateId ? `${l.vatTypeId}|${l.vatRateId}` : '',
          costCentreId: l.costCentreId ?? '',
          ...Object.fromEntries(keep.map((k) => [k, String(l[k] ?? '')])),
        }))
      : [{ ...blank }],
  );
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));
  const nonPo = h.nonPo === 'yes';
  // The form's checks (unchanged), per field: shown as you go and in the error summary.
  const rules = (rs: GridValue[]): Rules => ({
    vendorId: !edit && !h.vendorId && 'Choose the vendor.',
    supplierExternalInvoiceRef:
      !edit && !h.supplierExternalInvoiceRef.trim() && "Enter the vendor's invoice number.",
    file: !edit && !file && "Attach the vendor's invoice (PDF or image).",
    directExpenseReason:
      nonPo && !h.directExpenseReason.trim() && 'Give the reason for an invoice without a purchase order.',
    nonPo:
      !edit &&
      nonPo &&
      !can('finance.invoice.non_po') &&
      'You do not have permission to enter invoices without a purchase order.',
    lines: rs.some((r) => Number(r.unitRate) < 0) && 'Rates cannot be negative.',
  });
  const v = useDocValidation(rules(rows), checkLines(rows, cols, ['quantity']), w.error);
  const dirty = useDirty({ h, rows, file: file?.name });
  const submit = async (rs: GridValue[] = rows) => {
    const errs = checkLines(rs, cols, ['quantity']);
    setErrors(errs);
    const p = firstProblem(rules(rs));
    setProblem(p);
    v.validate();
    if (p || Object.keys(errs).length) return;
    const lines = toLines(
      rs,
      cols.filter((c) => c.key !== 'vat'),
    ).map((l, i) => ({
      externalSupplierLineRef: nul(rs[i]?.externalSupplierLineRef ?? ''),
      ...l,
      discountAmount: l.discountAmount ?? 0,
      ...vatPair(rs[i]?.vat),
      ...(rs[i]?.purchaseOrderId
        ? {
            purchaseOrderId: rs[i]?.purchaseOrderId,
            purchaseOrderLineId: nul(rs[i]?.purchaseOrderLineId ?? ''),
          }
        : {}),
      ...(rs[i]?.jobId ? { jobId: rs[i]?.jobId } : {}),
    }));
    const flags = {
      isTaxInclusive: h.isTaxInclusive === 'yes',
      isReverseCharge: h.isReverseCharge === 'yes',
    };
    if (edit) {
      save({
        concurrencyStamp: edit.document.concurrencyStamp,
        accountingDate: h.accountingDate,
        taxDate: h.taxDate,
        dueDate: nul(h.dueDate),
        lines,
        ...flags,
        directExpenseReason: nonPo ? h.directExpenseReason.trim() : null,
      });
      return;
    }
    const content = await readFile(file!);
    save(
      {
        vendorId: h.vendorId,
        supplierExternalInvoiceRef: h.supplierExternalInvoiceRef.trim(),
        supplierInvoiceDate: h.supplierInvoiceDate,
        receivedDate: h.receivedDate,
        accountingDate: h.accountingDate,
        taxDate: h.taxDate,
        transactionCurrencyCode: h.transactionCurrencyCode,
        originalFileName: file!.name,
        originalFileContentBase64: content,
        originalContentType: file!.type || 'application/octet-stream',
        supplierDocumentType: 'TaxInvoice',
        dueDate: nul(h.dueDate),
        ...flags,
        isNonPoDirectExpense: nonPo,
        directExpenseReason: nonPo ? h.directExpenseReason.trim() : null,
        lines,
      },
      `${FIN}/purchase-invoices/intake`,
    );
  };
  if (line && edit)
    return (
      <LineChangeShell
        change={line}
        noun="draft purchase invoice"
        name={(r) => r.description ?? ''}
        rows={rows}
        setRows={setRows}
        cols={cols}
        errors={errors}
        problem={problem}
        busy={w.isPending}
        error={w.error}
        onClose={onClose}
        submit={(rs) => void submit(rs)}
      />
    );
  return (
    <Shell
      open={open}
      onClose={onClose}
      title={edit ? `Edit ${edit.document.draftReference}` : 'Record a vendor invoice'}
      description={
        edit
          ? 'Saving returns the invoice to Draft and releases any purchase-order matching.'
          : "Enter the vendor's tax invoice and attach the original. Every line needs a VAT treatment."
      }
      error={w.error}
      busy={w.isPending}
      submit={edit ? 'Save changes' : 'Save as draft'}
      onSubmit={plain(() => void submit())}
      andSubmit={andSubmit?.(() => void submit())}
      validation={v}
      dirty={dirty}
    >
      <div className={grid}>
        {edit ? null : (
          <>
            <LookupPick
              label="Vendor"
              name="vendorId"
              required
              spec={VENDOR}
              value={h.vendorId}
              error={v.error('vendorId')}
              onChange={set('vendorId')}
            />
            <TextField
              label="Vendor invoice number"
              name="supplierExternalInvoiceRef"
              error={v.error('supplierExternalInvoiceRef')}
              required
              value={h.supplierExternalInvoiceRef}
              onChange={(e) => set('supplierExternalInvoiceRef')(e.target.value)}
            />
            <LookupPick
              label="Currency"
              name="transactionCurrencyCode"
              required
              spec={CURRENCY}
              value={h.transactionCurrencyCode}
              error={v.error('transactionCurrencyCode')}
              onChange={set('transactionCurrencyCode')}
            />
            <TextField
              label="Vendor invoice date"
              type="date"
              required
              value={h.supplierInvoiceDate}
              onChange={(e) => set('supplierInvoiceDate')(e.target.value)}
            />
            <TextField
              label="Received on"
              type="date"
              required
              value={h.receivedDate}
              onChange={(e) => set('receivedDate')(e.target.value)}
            />
            <TextField
              label="Original invoice file"
              name="file"
              error={v.error('file')}
              type="file"
              required
              accept=".pdf,image/*"
              onChange={(e) => setFile((e.target as HTMLInputElement).files?.[0])}
            />
            <SelectField
              label="Against a purchase order"
              name="nonPo"
              error={v.error('nonPo')}
              value={h.nonPo}
              onChange={(e) => set('nonPo')(e.target.value)}
              options={[
                { value: 'yes', label: 'No — direct expense' },
                { value: 'no', label: 'Yes — match it to the PO afterwards' },
              ]}
            />
          </>
        )}
        <TextField
          label="Accounting date"
          type="date"
          required
          value={h.accountingDate}
          onChange={(e) => set('accountingDate')(e.target.value)}
        />
        <TextField
          label="Tax date"
          type="date"
          required
          value={h.taxDate}
          onChange={(e) => set('taxDate')(e.target.value)}
        />
        <TextField
          label="Due date"
          type="date"
          value={h.dueDate}
          onChange={(e) => set('dueDate')(e.target.value)}
        />
        <SelectField
          label="Prices include VAT"
          value={h.isTaxInclusive}
          onChange={(e) => set('isTaxInclusive')(e.target.value)}
          options={[
            { value: 'no', label: 'No' },
            { value: 'yes', label: 'Yes' },
          ]}
        />
        <SelectField
          label="Reverse charge (import of services)"
          value={h.isReverseCharge}
          onChange={(e) => set('isReverseCharge')(e.target.value)}
          options={[
            { value: 'no', label: 'No' },
            { value: 'yes', label: 'Yes' },
          ]}
        />
        {nonPo ? (
          <TextField
            label="Reason (no purchase order)"
            name="directExpenseReason"
            error={v.error('directExpenseReason')}
            required
            value={h.directExpenseReason}
            onChange={(e) => set('directExpenseReason')(e.target.value)}
          />
        ) : null}
      </div>
      <h3 className="border-t border-border-subtle pt-5 text-body font-semibold">Item table</h3>
      <LineGrid
        caption="Invoice lines"
        cols={cols}
        rows={rows}
        blank={blank}
        errors={errors}
        listErrors={false}
        onChange={setRows}
        addLabel="Add new row"
        amount={(r) => aed(lineNet(r))}
      />
      <Totals rows={rows} currency={h.transactionCurrencyCode} />
    </Shell>
  );
}

/* ---------------- Receipts and vendor payments ---------------- */

interface OpenItemRow {
  id: string;
  internalDocumentNumber: string;
  supplierInvoiceRef?: string | null;
  currencyCode: string;
  remainingAmount: number;
  dueDate?: string | null;
  financialState: string;
}

function useOpenItems(kind: 'ar' | 'ap', partyId: string) {
  const can = useFinCan();
  const q = useFinGet<OpenItemRow[]>(
    `${FIN}/${kind}/open-items?${kind === 'ar' ? 'customerId' : 'vendorId'}=${encodeURIComponent(partyId)}`,
    !!partyId && can(kind === 'ar' ? 'finance.ar.view' : 'finance.ap.view'),
  );
  return useMemo(
    () =>
      (q.data ?? [])
        .filter((x) => x.financialState === 'Open' || x.financialState === 'PartiallySettled')
        .map((x) => ({
          value: x.id,
          label: `${x.internalDocumentNumber}${x.supplierInvoiceRef ? ` (${x.supplierInvoiceRef})` : ''} · ${x.currencyCode} ${aed(x.remainingAmount)} due`,
          hint: x.dueDate ? `Due ${x.dueDate}` : undefined,
        })),
    [q.data],
  );
}

export function SettlementForm({
  kind,
  open,
  onClose,
  edit,
  onDone,
}: FormProps & { kind: 'receipts' | 'vendor-payments' }) {
  const ar = kind === 'receipts';
  const d = edit?.document;
  const { save, w, andSubmit, plain } = useSave(kind, edit, onDone);
  const methods = useOpts('payment-methods');
  const banks = useOpts('company-bank-accounts');
  const [h, setH] = useState({
    partyId: (ar ? d?.customerId : d?.vendorId) ?? '',
    date: d?.accountingDate ?? today(),
    accountingDate: d?.accountingDate ?? today(),
    currency: d?.transactionCurrencyCode ?? 'AED',
    excess: ar ? 'CustomerAdvance' : 'Reject',
    reference: d?.supplierExternalInvoiceRef ?? '',
    notes: '',
  });
  const items = useOpenItems(ar ? 'ar' : 'ap', h.partyId);
  const fcols: GridCol[] = [
    { key: 'paymentMethodId', label: 'Method', kind: 'pick', options: methods, required: true, width: '20%' },
    {
      key: 'companyBankAccountId',
      label: 'Bank / cash account',
      kind: 'pick',
      options: banks,
      required: true,
      width: '24%',
    },
    { key: 'originalAmount', label: 'Amount', kind: 'number', required: true, width: '13%' },
    { key: 'valueDate', label: 'Value date', kind: 'date', required: true, width: '14%' },
    { key: 'paymentReference', label: 'Reference', width: '15%' },
    { key: 'chequeNumber', label: 'Cheque no.', width: '12%' },
  ];
  const acols: GridCol[] = [
    {
      key: 'item',
      label: ar ? 'Customer invoice' : 'Vendor invoice',
      kind: 'pick',
      options: items,
      required: true,
      width: '65%',
    },
    { key: 'amount', label: 'Amount', kind: 'number', required: true, width: '25%' },
  ];
  const fblank: GridValue = {
    paymentMethodId: '',
    companyBankAccountId: '',
    originalAmount: '',
    valueDate: today(),
    paymentReference: '',
    chequeNumber: '',
  };
  const [funding, setFunding] = useState<GridValue[]>(
    edit?.fundingLines.length
      ? edit.fundingLines.map((f) => ({
          paymentMethodId: f.paymentMethodId,
          companyBankAccountId: f.companyBankAccountId,
          originalAmount: num(f.originalAmount),
          valueDate: f.valueDate,
          paymentReference: f.paymentReference ?? '',
          chequeNumber: '',
        }))
      : [{ ...fblank }],
  );
  // Draft allocation plan: receipt lines "ReceiptAllocation" → priorTaxEventId (RCS:1366-1383);
  // vendor payment lines "AP_ALLOC" → originalDocumentLineId (VPS:1527-1549).
  const [allocs, setAllocs] = useState<GridValue[]>(
    (edit?.lines ?? [])
      .filter((l) => (ar ? l.classification === 'ReceiptAllocation' : l.description === 'AP_ALLOC'))
      .map((l) => ({
        item: String((ar ? l.priorTaxEventId : l.originalDocumentLineId) ?? ''),
        amount: num(l.netAmount),
      })),
  );
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [aerrors, setAerrors] = useState<Record<number, string>>({});
  const [, setProblem] = useState<string>();
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));
  const total = funding.reduce((s, r) => s + (Number(r.originalAmount) || 0), 0);
  const allocated = allocs.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  // The form's checks (unchanged), per field and per line: shown as you go and in the error summary.
  const header: Rules = {
    partyId: !h.partyId && `Choose the ${ar ? 'customer' : 'vendor'}.`,
    allocations:
      allocated > total + 0.0001
        ? 'Allocations are more than the amount received/paid.'
        : new Set(allocs.map((a) => a.item)).size < allocs.length && 'The same invoice is allocated twice.',
    excess:
      !ar &&
      h.excess === 'Reject' &&
      total > allocated + 0.0001 &&
      'The payment is more than the invoices allocated. Allocate the rest, or choose how to keep the excess.',
  };
  const lineRules: Rules = {};
  for (const [i, m] of Object.entries(checkLines(funding, fcols, ['originalAmount'])))
    lineRules[`funding.${i}`] = `Funding line ${Number(i) + 1}: ${m}`;
  for (const [i, m] of Object.entries(checkLines(allocs, acols, ['amount'])))
    lineRules[`allocations.${i}`] = `Invoice line ${Number(i) + 1}: ${m}`;
  const v = useFormValidation({ ...header, ...lineRules }, { serverError: w.error });
  const dirty = useDirty({ h, funding, allocs });
  const submit = () => {
    const e1 = checkLines(funding, fcols, ['originalAmount']);
    const e2 = checkLines(allocs, acols, ['amount']);
    setErrors(e1);
    setAerrors(e2);
    const p = firstProblem(header);
    setProblem(p);
    v.validate();
    if (p || Object.keys(e1).length || Object.keys(e2).length) return;
    const fl = funding.map((f) => ({
      paymentMethodId: f.paymentMethodId,
      companyBankAccountId: f.companyBankAccountId,
      ...(ar ? { currencyCode: h.currency } : {}),
      originalAmount: Number(f.originalAmount),
      valueDate: f.valueDate,
      paymentReference: nul(f.paymentReference ?? ''),
      chequeNumber: nul(f.chequeNumber ?? ''),
    }));
    const al = allocs.map((a) =>
      ar
        ? { targetOpenItemId: a.item, allocationAmount: Number(a.amount) }
        : { targetApOpenItemId: a.item, allocatedAmount: Number(a.amount) },
    );
    const stamp = edit ? { concurrencyStamp: edit.document.concurrencyStamp } : {};
    if (ar)
      save({
        ...stamp,
        ...(edit ? {} : { customerId: h.partyId, transactionCurrencyCode: h.currency }),
        receiptDate: h.date,
        accountingDate: h.accountingDate,
        valueDate: funding[0]?.valueDate ?? h.date,
        fundingLines: fl,
        allocations: al,
        excessHandlingMode: h.excess,
        reference: nul(h.reference),
        notes: nul(h.notes),
      });
    else
      save({
        ...stamp,
        ...(edit ? {} : { vendorId: h.partyId }),
        paymentDate: h.date,
        accountingDate: h.accountingDate,
        currencyCode: h.currency,
        excessHandlingMode: h.excess,
        externalPaymentRef: nul(h.reference),
        notes: nul(h.notes),
        fundingLines: fl,
        allocations: al,
      });
  };
  const excess = ar
    ? [
        { value: 'CustomerAdvance', label: 'Keep as customer advance' },
        { value: 'UnallocatedReceipt', label: 'Leave unallocated' },
      ]
    : [
        { value: 'Reject', label: 'Not allowed — pay invoices exactly' },
        { value: 'VendorAdvance', label: 'Keep as vendor advance' },
        { value: 'UnallocatedPayment', label: 'Leave unallocated' },
      ];
  return (
    <Shell
      open={open}
      onClose={onClose}
      title={
        edit ? `Edit ${edit.document.draftReference}` : ar ? 'New customer receipt' : 'New vendor payment'
      }
      description={
        ar
          ? 'Record money received and which customer invoices it settles. Nothing reaches the bank or ledger until it is posted.'
          : 'Prepare a payment and the vendor invoices it settles. It needs another person to approve; nothing is paid or posted here.'
      }
      error={w.error}
      busy={w.isPending}
      submit={edit ? 'Save changes' : 'Save as draft'}
      onSubmit={plain(() => submit())}
      andSubmit={andSubmit?.(() => submit())}
      validation={v}
      dirty={dirty}
    >
      <div className={grid}>
        {edit ? null : (
          <>
            <LookupPick
              label={ar ? 'Customer' : 'Vendor'}
              name="partyId"
              error={v.error('partyId')}
              required
              spec={ar ? CUSTOMER : VENDOR}
              value={h.partyId}
              onChange={(v) => {
                set('partyId')(v);
                setAllocs([]);
              }}
            />
            {ar ? (
              <LookupPick
                label="Currency"
                required
                spec={CURRENCY}
                value={h.currency}
                onChange={set('currency')}
              />
            ) : null}
          </>
        )}
        {!ar ? (
          <LookupPick
            label="Currency"
            required
            spec={CURRENCY}
            value={h.currency}
            onChange={set('currency')}
          />
        ) : null}
        <TextField
          label={ar ? 'Receipt date' : 'Payment date'}
          type="date"
          required
          value={h.date}
          onChange={(e) => set('date')(e.target.value)}
        />
        <TextField
          label="Accounting date"
          type="date"
          required
          value={h.accountingDate}
          onChange={(e) => set('accountingDate')(e.target.value)}
        />
        <SelectField
          label="Amount not allocated"
          name="excess"
          error={v.error('excess')}
          value={h.excess}
          onChange={(e) => set('excess')(e.target.value)}
          options={excess}
        />
        <TextField label="Reference" value={h.reference} onChange={(e) => set('reference')(e.target.value)} />
      </div>
      <h3 className="text-body-s font-semibold">{ar ? 'Money received' : 'Paid from'}</h3>
      <LineGrid
        caption="Funding lines"
        addLabel="Add new row"
        cols={fcols}
        rows={funding}
        blank={fblank}
        errors={errors}
        listErrors={false}
        fieldScope="funding"
        onChange={setFunding}
      />
      <h3 className="text-body-s font-semibold">Invoices settled</h3>
      {h.partyId && !items.length ? (
        <p className="text-body-s text-fg-muted">No open invoices for this {ar ? 'customer' : 'vendor'}.</p>
      ) : null}
      <LineGrid
        caption="Allocations"
        addLabel="Add new row"
        cols={acols}
        rows={allocs}
        blank={{ item: '', amount: '' }}
        errors={aerrors}
        listErrors={false}
        fieldScope="allocations"
        onChange={setAllocs}
      />
      {allocs.length === 0 ? (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setAllocs([{ item: '', amount: '' }])}
        >
          Allocate to an invoice
        </Button>
      ) : null}
      <p className="text-right text-body-s text-fg-muted">
        Total {aed(total)} · allocated {aed(allocated)} · not allocated {aed(Math.max(0, total - allocated))}
      </p>
      <TextareaField label="Notes" value={h.notes} onChange={(e) => set('notes')(e.target.value)} />
    </Shell>
  );
}

/* ---------------- Journal voucher ---------------- */

export function JournalVoucherForm({ open, onClose, edit, onDone, line }: FormProps) {
  const d = edit?.document;
  const { save, w, andSubmit, plain } = useSave('journal-vouchers', edit, onDone);
  const accounts = useFinGet<
    {
      id: string;
      accountCode: string;
      name: string;
      isActive: boolean;
      isPostingAccount: boolean;
      controlAccountRole?: string | null;
    }[]
  >(`${FIN}/chart-of-accounts?postingOnly=true`);
  const accOpts = useMemo(
    () =>
      (accounts.data ?? [])
        .filter((a) => a.isActive && !a.controlAccountRole)
        .map((a) => ({ value: a.id, label: `${a.accountCode} · ${a.name}`, keywords: a.accountCode })),
    [accounts.data],
  );
  const centres = useOpts('cost-centres');
  const currencies = useOpts('currencies', 'isoCode');
  const [h, setH] = useState({
    accountingDate: d?.accountingDate ?? today(),
    narration: d?.directExpenseReason ?? '',
    referenceNumber: d?.supplierExternalInvoiceRef ?? '',
    evidenceReference: d?.originalEvidenceFileName ?? '',
  });
  const cols: GridCol[] = [
    { key: 'glAccountId', label: 'Account', kind: 'pick', options: accOpts, required: true, width: '30%' },
    {
      key: 'direction',
      label: 'Dr / Cr',
      kind: 'pick',
      required: true,
      options: [
        { value: 'Debit', label: 'Debit' },
        { value: 'Credit', label: 'Credit' },
      ],
      width: '11%',
    },
    { key: 'originalAmount', label: 'Amount', kind: 'number', required: true, width: '13%' },
    {
      key: 'currencyCode',
      label: 'Currency',
      kind: 'pick',
      options: currencies,
      required: true,
      width: '10%',
    },
    { key: 'costCentreId', label: 'Cost centre', kind: 'pick', options: centres, width: '16%' },
    { key: 'description', label: 'Line note', width: '20%' },
  ];
  const blank: GridValue = {
    glAccountId: '',
    direction: 'Debit',
    originalAmount: '',
    currencyCode: 'AED',
    costCentreId: '',
    description: '',
  };
  const [rows, setRows] = useState<GridValue[]>(
    edit?.lines.length
      ? edit.lines.map((l) => ({
          glAccountId: l.glAccountId ?? '',
          direction: Number(l.debitAmount ?? 0) > 0 ? 'Debit' : 'Credit',
          originalAmount: num(Number(l.debitAmount ?? 0) > 0 ? l.debitAmount : l.creditAmount),
          currencyCode: l.currencyCode ?? 'AED',
          costCentreId: l.costCentreId ?? '',
          description: l.description ?? '',
        }))
      : [{ ...blank }, { ...blank, direction: 'Credit' }],
  );
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));
  const aedOnly = rows.every((r) => r.currencyCode === 'AED');
  const dr = rows
    .filter((r) => r.direction === 'Debit')
    .reduce((s, r) => s + (Number(r.originalAmount) || 0), 0);
  const cr = rows
    .filter((r) => r.direction === 'Credit')
    .reduce((s, r) => s + (Number(r.originalAmount) || 0), 0);
  // The form's checks (unchanged), per field: shown as you go and in the error summary.
  const rules = (rs: GridValue[]): Rules => ({
    narration: !h.narration.trim() && 'Write the narration.',
    lines: rs.length < 2 && 'A journal needs at least two lines.',
  });
  const v = useDocValidation(rules(rows), checkLines(rows, cols, ['originalAmount']), w.error);
  const dirty = useDirty({ h, rows });
  const submit = (rs: GridValue[] = rows) => {
    const errs = checkLines(rs, cols, ['originalAmount']);
    setErrors(errs);
    const p = firstProblem(rules(rs));
    setProblem(p);
    v.validate();
    if (p || Object.keys(errs).length) return;
    save({
      ...(edit ? { concurrencyStamp: edit.document.concurrencyStamp } : {}),
      accountingDate: h.accountingDate,
      narration: h.narration.trim(),
      referenceNumber: nul(h.referenceNumber),
      evidenceReference: nul(h.evidenceReference),
      reasonCode: null,
      lines: toLines(rs, cols),
    });
  };
  if (line && edit)
    return (
      <LineChangeShell
        change={line}
        noun="draft journal voucher"
        name={(r) => r.description || accOpts.find((o) => o.value === r.glAccountId)?.label || 'journal line'}
        rows={rows}
        setRows={setRows}
        cols={cols}
        errors={errors}
        problem={problem}
        busy={w.isPending}
        error={w.error}
        onClose={onClose}
        submit={(rs) => void submit(rs)}
      />
    );
  return (
    <Shell
      open={open}
      onClose={onClose}
      title={edit ? `Edit ${edit.document.draftReference}` : 'New journal voucher'}
      description="A manual journal between ordinary accounts. Control accounts (receivables, payables, VAT, accruals, PDC) are not offered. It must balance before it can be submitted, and another person approves it."
      error={w.error}
      busy={w.isPending}
      submit={edit ? 'Save changes' : 'Save as draft'}
      onSubmit={plain(() => submit())}
      andSubmit={andSubmit?.(() => submit())}
      validation={v}
      dirty={dirty}
    >
      <div className={grid}>
        <TextField
          label="Accounting date"
          type="date"
          required
          value={h.accountingDate}
          onChange={(e) => set('accountingDate')(e.target.value)}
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
        />
        <TextareaField
          label="Narration"
          name="narration"
          error={v.error('narration')}
          required
          value={h.narration}
          onChange={(e) => set('narration')(e.target.value)}
        />
      </div>
      <LineGrid
        caption="Journal lines"
        addLabel="Add new row"
        cols={cols}
        rows={rows}
        blank={blank}
        errors={errors}
        listErrors={false}
        onChange={setRows}
      />
      <p
        className={`text-right text-body-s ${aedOnly && Math.abs(dr - cr) > 0.0001 ? 'text-danger' : 'text-fg-muted'}`}
      >
        Debits {aed(dr)} · Credits {aed(cr)}
        {aedOnly
          ? Math.abs(dr - cr) > 0.0001
            ? ` · out of balance by ${aed(Math.abs(dr - cr))} (allowed in a draft, not on submit)`
            : ' · balanced'
          : ' · foreign-currency lines are converted to AED by the server'}
      </p>
    </Shell>
  );
}

export function DocForm(props: FormProps & { kind: DocKind }) {
  const { kind, ...p } = props;
  const key = `${kind}-${props.edit?.document.id ?? 'new'}-${props.line ? `${props.line.mode}${props.line.index}` : 'all'}`;
  if (kind === 'sales-invoices') return <SalesInvoiceForm key={key} {...p} />;
  if (kind === 'purchase-invoices') return <PurchaseInvoiceForm key={key} {...p} />;
  if (kind === 'journal-vouchers') return <JournalVoucherForm key={key} {...p} />;
  return <SettlementForm key={key} kind={kind} {...p} />;
}
