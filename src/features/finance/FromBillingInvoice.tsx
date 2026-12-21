import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Button } from '@/shared/ui/Button';
import { SelectField, TextField } from '@/shared/ui/Field';
import { useToast } from '@/shared/ui/Toast';
import { today } from '@/features/commercial/commercial-api';
import { FIN, useFinCan, useFinWrite } from './finance-api';
import { FormDialog, Problem, formGrid, nul } from './accounts-d-ui';
import { InvoiceExtraFields } from './InvoiceExtraFields';
import { NO_EXTRAS, createExtras, servicePeriodProblem, type InvoiceExtras } from './invoice-extras';

/**
 * Draft sales invoice from a billing preparation (BE-159, POST /accounts/sales-invoices/from-billing,
 * finance.sales_invoice.prepare). The lines and their service periods come from the reserved charges; the
 * header service period, contact, branch and remittance bank are optional (PrepareSalesInvoiceFromBillingRequest).
 * Only for customer preparations whose charges are still reserved. Creates a draft only — never posts.
 */
export function FromBillingInvoiceButton({
  preparationId,
  customerId,
  currency,
  status,
}: {
  preparationId: string;
  customerId: unknown;
  currency: unknown;
  status: string;
}) {
  const can = useFinCan();
  const [open, setOpen] = useState(false);
  if (!customerId || status !== 'Reserved' || !can('finance.sales_invoice.prepare')) return null;
  return (
    <>
      <Button onClick={() => setOpen(true)}>Create sales invoice</Button>
      {open ? (
        <FromBillingDialog
          preparationId={preparationId}
          customerId={String(customerId)}
          currency={typeof currency === 'string' ? currency : 'AED'}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function FromBillingDialog({
  preparationId,
  customerId,
  currency,
  onClose,
}: {
  preparationId: string;
  customerId: string;
  currency: string;
  onClose: () => void;
}) {
  const w = useFinWrite();
  const toast = useToast();
  const navigate = useNavigate();
  const [h, setH] = useState({
    invoiceDate: today(),
    accountingDate: today(),
    taxDate: today(),
    dueDate: '',
    isTaxInclusive: 'no',
  });
  const [x, setX] = useState<InvoiceExtras>(NO_EXTRAS);
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));
  const submit = () => {
    const p = servicePeriodProblem(x.servicePeriodFrom, x.servicePeriodTo);
    setProblem(p || undefined);
    if (p) return;
    w.mutate(
      {
        method: 'post',
        path: `${FIN}/sales-invoices/from-billing`,
        body: {
          billingPreparationId: preparationId,
          billToCustomerId: null,
          invoiceDate: h.invoiceDate,
          accountingDate: h.accountingDate,
          taxDate: h.taxDate,
          dueDate: nul(h.dueDate),
          isTaxInclusive: h.isTaxInclusive === 'yes',
          ...createExtras(x, false),
        },
      },
      {
        onSuccess: (r) => {
          const id = (r as { document?: { id?: string } } | undefined)?.document?.id;
          onClose();
          toast({ title: 'Draft sales invoice created' });
          if (id) void navigate({ to: '/finance/docs/$kind/$id', params: { kind: 'sales-invoices', id } });
        },
      },
    );
  };
  return (
    <FormDialog
      open
      onClose={onClose}
      title="Create sales invoice"
      description="A draft invoice is made from the reserved charges. Service periods come from the charges unless you set one here."
      error={w.error}
      busy={w.isPending}
      submit="Create draft invoice"
      onSubmit={submit}
    >
      <div className={formGrid}>
        <TextField
          label="Invoice date"
          type="date"
          required
          value={h.invoiceDate}
          onChange={(e) => set('invoiceDate')(e.target.value)}
        />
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
          hint="Blank = from payment terms"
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
        <InvoiceExtraFields
          customerId={customerId}
          currency={currency}
          value={x}
          onChange={setX}
          error={() => undefined}
          project={false}
        />
      </div>
      <Problem text={problem} />
    </FormDialog>
  );
}
