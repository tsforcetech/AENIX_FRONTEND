import { useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Card } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { useToast } from '@/shared/ui/Toast';
import {
  LineGrid,
  LookupPick,
  checkLines,
  type GridCol,
  type GridValue,
} from '@/features/ops-shared/LineGrid';
import { Loadable, Section, d, dt } from '@/features/ops-shared/ops-ui';
import { today } from '@/features/commercial/commercial-api';
import { aed, useFinCan, useFinGet, useFinWrite } from './finance-api';
import { right, useNames } from './finance-ui';
import { useOpts, useVatOpts, vatPair } from './DocForms';
import { Denied, FormDialog, Problem, StatusBadge, formGrid, nul } from './accounts-d-ui';
import {
  GAP_PATH,
  GAP_PERM,
  proFormaDateProblem,
  type CreateProForma,
  type ProFormaDetail,
} from './gap-b-api';

/**
 * GAP-B pro-forma invoices: create (POST /accounts/pro-forma, finance.proforma.manage) and view
 * (GET /accounts/pro-forma/{id}, finance.sales_invoice.view). A pro-forma is a quotation-style document with an
 * estimated tax; it does not post. Converting it to a sales invoice is not offered here.
 */
const crumbs = [
  { label: 'Finance workbench', to: '/finance' },
  { label: 'Sales invoices', to: '/finance/docs/sales-invoices' },
];
const CUSTOMER = { resource: 'customers', value: 'id' } as const;
const CURRENCY = { resource: 'currencies', value: 'isoCode' } as const;
const TERMS = { resource: 'payment-terms', value: 'id' } as const;

const BLANK: GridValue = {
  serviceId: '',
  description: '',
  quantity: '1',
  uomCode: '',
  unitRate: '',
  discountAmount: '0',
  vat: '',
};

export function ProFormaForm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const w = useFinWrite();
  const toast = useToast();
  const navigate = useNavigate();
  const services = useOpts('services');
  const uoms = useOpts('uoms', 'code');
  const vat = useVatOpts();
  const [h, setH] = useState({
    customerId: '',
    billToCustomerId: '',
    issueDate: today(),
    validUntilDate: '',
    currencyCode: 'AED',
    paymentTermsId: '',
    sourceEvidenceRef: '',
    notes: '',
  });
  const [rows, setRows] = useState<GridValue[]>([{ ...BLANK }]);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));
  const cols: GridCol[] = [
    { key: 'serviceId', label: 'Service', kind: 'pick', options: services, width: '16%' },
    { key: 'description', label: 'Description', required: true, width: '22%' },
    { key: 'quantity', label: 'Qty', kind: 'number', required: true, width: '8%' },
    { key: 'uomCode', label: 'Unit', kind: 'pick', options: uoms, required: true, width: '10%' },
    { key: 'unitRate', label: 'Rate', kind: 'number', required: true, width: '10%' },
    { key: 'discountAmount', label: 'Discount', kind: 'number', width: '9%' },
    { key: 'vat', label: 'VAT', kind: 'pick', options: vat, required: true, width: '20%' },
  ];
  const submit = () => {
    const errs = checkLines(rows, cols, ['quantity']);
    setErrors(errs);
    const p =
      (!h.customerId && 'Choose the customer.') ||
      (!h.currencyCode && 'Choose the currency.') ||
      proFormaDateProblem(h.issueDate, h.validUntilDate) ||
      (rows.some((r) => Number(r.unitRate) < 0) && 'Rates cannot be negative.') ||
      undefined;
    setProblem(p);
    if (p || Object.keys(errs).length) return;
    const body: CreateProForma = {
      customerId: h.customerId,
      billToCustomerId: nul(h.billToCustomerId),
      issueDate: h.issueDate,
      validUntilDate: nul(h.validUntilDate),
      currencyCode: h.currencyCode,
      paymentTermsId: nul(h.paymentTermsId),
      sourceEvidenceRef: nul(h.sourceEvidenceRef),
      notes: nul(h.notes),
      lines: rows.map((r) => ({
        serviceId: nul(r.serviceId ?? ''),
        description: (r.description ?? '').trim(),
        quantity: Number(r.quantity),
        uomCode: r.uomCode ?? '',
        unitRate: Number(r.unitRate),
        discountAmount: Number(r.discountAmount || 0),
        ...vatPair(r.vat),
      })),
    };
    w.mutate(
      { method: 'post', path: GAP_PATH.proForma, body },
      {
        onSuccess: (r) => {
          const id = (r as unknown as ProFormaDetail | undefined)?.header?.id;
          toast({ title: 'Pro-forma created' });
          onClose();
          if (id) void navigate({ to: '/finance/pro-forma/$id', params: { id } });
        },
      },
    );
  };
  return (
    <FormDialog
      open={open}
      title="New pro-forma"
      description="A pro-forma shows the customer what they will be invoiced, with an estimated VAT. It is not a tax invoice and does not post to the ledger."
      onClose={() => {
        w.reset();
        onClose();
      }}
      error={w.error}
      busy={w.isPending}
      submit="Create pro-forma"
      onSubmit={submit}
    >
      <div className={formGrid}>
        <LookupPick
          label="Customer"
          required
          spec={CUSTOMER}
          value={h.customerId}
          onChange={set('customerId')}
        />
        <LookupPick
          label="Bill to (optional)"
          spec={CUSTOMER}
          value={h.billToCustomerId}
          onChange={set('billToCustomerId')}
          allLabel="Same as customer"
        />
        <LookupPick
          label="Currency"
          required
          spec={CURRENCY}
          value={h.currencyCode}
          onChange={set('currencyCode')}
        />
        <TextField
          label="Issue date"
          type="date"
          required
          value={h.issueDate}
          onChange={(e) => set('issueDate')(e.target.value)}
        />
        <TextField
          label="Valid until (optional)"
          type="date"
          value={h.validUntilDate}
          onChange={(e) => set('validUntilDate')(e.target.value)}
          error={proFormaDateProblem(h.issueDate, h.validUntilDate)}
        />
        <LookupPick
          label="Payment terms (optional)"
          spec={TERMS}
          value={h.paymentTermsId}
          onChange={set('paymentTermsId')}
          allLabel="None"
        />
        <TextField
          label="Evidence reference (optional)"
          hint="Order, contract or email the pro-forma is based on"
          value={h.sourceEvidenceRef}
          onChange={(e) => set('sourceEvidenceRef')(e.target.value)}
        />
      </div>
      <LineGrid
        caption="Pro-forma lines"
        cols={cols}
        rows={rows}
        onChange={setRows}
        blank={BLANK}
        errors={errors}
        amount={(r) => aed(Number(r.quantity || 0) * Number(r.unitRate || 0) - Number(r.discountAmount || 0))}
      />
      <TextareaField
        label="Notes (optional)"
        value={h.notes}
        onChange={(e) => set('notes')(e.target.value)}
      />
      <Problem text={problem} />
    </FormDialog>
  );
}

export function ProFormaPage() {
  const { id } = useParams({ strict: false });
  const can = useFinCan();
  const allowed = can(GAP_PERM.proFormaView);
  const q = useFinGet<ProFormaDetail>(
    `${GAP_PATH.proForma}/${encodeURIComponent(String(id ?? ''))}`,
    allowed,
  );
  const customer = useNames('customers', allowed);
  if (!allowed) return <Denied title="Pro-forma" />;
  return (
    <div className="space-y-5">
      <Loadable q={q}>
        {({ header: p, lines }) => (
          <>
            <PageHeader
              title={`Pro-forma ${p.proFormaNumber}`}
              crumbs={crumbs}
              meta={<StatusBadge s={p.status} />}
              description="Not a tax invoice. VAT is an estimate; nothing is posted to the ledger."
            />
            <Card className="p-5">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Customer', value: customer(p.customerId) },
                  ...(p.billToCustomerId ? [{ label: 'Bill to', value: customer(p.billToCustomerId) }] : []),
                  { label: 'Issue date', value: p.issueDate },
                  { label: 'Valid until', value: d(p.validUntilDate) },
                  { label: 'Currency', value: p.currencyCode },
                  { label: 'Payment terms', value: d(p.paymentTermsSnapshot) },
                  { label: 'Net', value: aed(p.netAmount) },
                  { label: 'Estimated VAT', value: aed(p.estimatedTaxAmount) },
                  { label: 'Total', value: aed(p.grossAmount) },
                  { label: 'Evidence', value: d(p.sourceEvidenceRef) },
                  { label: 'Created', value: dt(p.createdAtUtc) },
                  ...(p.notes ? [{ label: 'Notes', value: p.notes }] : []),
                ]}
              />
            </Card>
            <Section title="Lines">
              <Card>
                <DataTable
                  caption="Pro-forma lines"
                  rows={lines}
                  rowKey={(l) => l.id}
                  emptyTitle="No lines"
                  columns={[
                    { key: 'n', header: '#', cell: (l) => String(l.lineNumber) },
                    { key: 'd', header: 'Description', cell: (l) => l.description },
                    {
                      key: 'q',
                      header: 'Qty',
                      align: right,
                      cell: (l) => `${String(l.quantity)} ${l.uomCode}`,
                    },
                    {
                      key: 'r',
                      header: 'Rate',
                      align: right,
                      cell: (l) => aed(l.unitRate),
                      hideOnMobile: true,
                    },
                    {
                      key: 'x',
                      header: 'Discount',
                      align: right,
                      cell: (l) => aed(l.discountAmount),
                      hideOnMobile: true,
                    },
                    { key: 'net', header: 'Net', align: right, cell: (l) => aed(l.netAmount) },
                    {
                      key: 'v',
                      header: 'Est. VAT',
                      align: right,
                      cell: (l) => aed(l.estimatedTaxAmount),
                      hideOnMobile: true,
                    },
                    { key: 'g', header: 'Total', align: right, cell: (l) => aed(l.grossAmount) },
                  ]}
                />
              </Card>
            </Section>
          </>
        )}
      </Loadable>
    </div>
  );
}
