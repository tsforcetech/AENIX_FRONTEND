import { useNavigate } from '@tanstack/react-router';
import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { Button, ButtonLink } from '@/shared/ui/Button';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { SelectField, TextField, TextareaField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import {
  ENTRY_SHORTCUTS,
  Kbd,
  MOD,
  ShortcutsButton,
  StickyActionBar,
  useFormShortcuts,
} from '@/shared/ui/shortcuts';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { mutateNumbered } from '@/features/ops-shared/ops-ui';
import { COM, CURRENCY, CUSTOMER, money, today, useComCan, useComWrite } from './commercial-api';
import {
  CustomerCard,
  LinesTotals,
  PricedLinesTable,
  addressLabel,
  blankLine,
  linePricing,
  linesProblem,
  summarise,
  useCustomerDetail,
  type PricedLine,
} from './PricedLines';
import { SO } from './so-api';

/**
 * New direct sales order as one document (OP006.02), laid out like the prototype's sales-order page:
 * customer, contact and address, order references and route, and the service lines priced in place —
 * POST /sales-orders with `lines` inline (CreateDirectSalesOrderRequest). "Confirm" creates it, then
 * POST /sales-orders/{id}/confirm (needs commercial.sales_order.confirm).
 */
const MODES = ['Road', 'Sea', 'Air'] as const;

export function SalesOrderEditorPage() {
  const can = useComCan();
  const navigate = useNavigate();
  const toast = useToast();
  const write = useComWrite();
  const allowed = can('sales_order.manage');
  const canConfirm = can('sales_order.confirm');
  const [h, setH] = useState({
    orderDate: today(),
    customerId: '',
    customerContactId: '',
    customerAddressId: '',
    customerPoRef: '',
    customerExternalRef: '',
    currency: 'AED',
    expectedServiceDate: '',
    transportMode: '',
    originLocation: '',
    destinationLocation: '',
    notes: '',
  });
  const [lines, setLines] = useState<PricedLine[]>(() => [blankLine()]);
  const [problem, setProblem] = useState<string>();
  const [confirmAfter, setConfirmAfter] = useState(false);
  const [filledFor, setFilledFor] = useState('');
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));

  const customer = useCustomerDetail(h.customerId, allowed);
  // When a newly chosen customer loads, default the primary contact and default address (once per customer).
  const c = customer.data;
  if (c && filledFor !== c.id) {
    setFilledFor(c.id);
    const contact = customer.contacts.find((x) => x.isPrimary) ?? customer.contacts[0];
    const address = customer.addresses.find((x) => x.isDefault) ?? customer.addresses[0];
    setH((o) => ({ ...o, customerContactId: contact?.id ?? '', customerAddressId: address?.id ?? '' }));
  }

  const { subtotal, unpriced } = summarise(lines);

  const save = (andConfirm: boolean) => {
    if (write.isPending) return;
    setProblem(undefined);
    const p = !h.customerId
      ? 'Choose the customer.'
      : !h.currency
        ? 'Choose the currency.'
        : h.expectedServiceDate && h.expectedServiceDate < h.orderDate
          ? 'The expected service date cannot be before the order date.'
          : linesProblem(lines, andConfirm);
    if (p) return setProblem(p);
    setConfirmAfter(andConfirm);
    const body = {
      orderDate: h.orderDate,
      customerId: h.customerId,
      customerContactId: h.customerContactId || null,
      customerAddressId: h.customerAddressId || null,
      customerPoRef: h.customerPoRef.trim() || null,
      customerExternalRef: h.customerExternalRef.trim() || null,
      contractId: null,
      projectId: null,
      currency: h.currency,
      divisionId: null,
      ownerUserId: null,
      expectedServiceDate: h.expectedServiceDate || null,
      commercialTermsId: null,
      paymentTermsId: null,
      billingProfileId: null,
      executionMethodCode: null,
      transportMode: h.transportMode || null,
      originLocation: h.originLocation.trim() || null,
      destinationLocation: h.destinationLocation.trim() || null,
      notes: h.notes.trim() || null,
      lines: lines.map((l) => ({
        serviceId: l.serviceId,
        description: l.description.trim(),
        orderedQuantity: Number(l.quantity),
        unitOfMeasure: l.uom,
        currency: h.currency,
        ...linePricing(l),
        billingProfileId: null,
        executionMethodCode: null,
        transportMode: null,
        expectedServiceDate: h.expectedServiceDate || null,
        remarks: l.remarks.trim() || null,
      })),
    };
    mutateNumbered(write, 'SO', (n) => ({ method: 'post', path: SO, body: { ...body, orderNumber: n } }), {
      onSuccess: (r) => {
        const so = (r ?? {}) as { id?: string; concurrencyStamp?: string };
        const open = () => so.id && void navigate({ to: '/crm/sales-orders/$id', params: { id: so.id } });
        if (!andConfirm || !so.id) {
          toast({ title: 'Sales order saved as draft' });
          open();
          return;
        }
        write.mutate(
          {
            method: 'post',
            path: `${COM}/sales-orders/${encodeURIComponent(so.id)}/confirm`,
            body: { concurrencyStamp: so.concurrencyStamp, notes: null },
          },
          {
            onSuccess: () => {
              toast({ title: 'Sales order confirmed' });
              open();
            },
            onError: () => {
              toast({ title: 'Saved as draft, but it could not be confirmed. Open it to see why.' });
              open();
            },
          },
        );
      },
    });
  };

  useFormShortcuts({
    onSave: () => save(false),
    onPrimary: canConfirm ? () => save(true) : undefined,
    onAddLine: () => setLines((ls) => [...ls, blankLine()]),
  });

  if (!allowed)
    return (
      <div>
        <PageHeader title="New sales order" crumbs={[{ label: 'Sales orders', to: '/crm/sales-orders' }]} />
        <StatusMessage kind="denied" title="You do not have permission to create sales orders" />
      </div>
    );

  const cur = h.currency || 'AED';
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="New sales order"
        crumbs={[{ label: 'Sales orders', to: '/crm/sales-orders' }]}
        description="A direct order without a quotation. Prices follow the customer’s agreed rates."
      />
      <form
        noValidate
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          save(false);
        }}
      >
        <Card>
          <CardHeader title="Customer & order" />
          <CardBody className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-3 sm:col-span-2 lg:col-span-3">
              <LookupPick
                label="Customer"
                required
                spec={CUSTOMER}
                value={h.customerId}
                onChange={(v) =>
                  setH((o) => ({ ...o, customerId: v, customerContactId: '', customerAddressId: '' }))
                }
              />
              <CustomerCard c={customer.data} />
            </div>
            {customer.contacts.length ? (
              <SelectField
                label="Contact person"
                value={h.customerContactId}
                onChange={(e) => set('customerContactId')(e.target.value)}
                options={[
                  { value: '', label: 'No contact' },
                  ...customer.contacts.map((k) => ({
                    value: k.id,
                    label: `${k.fullName}${k.jobTitle ? ` · ${k.jobTitle}` : ''}${k.isPrimary ? ' (primary)' : ''}`,
                  })),
                ]}
              />
            ) : null}
            {customer.addresses.length ? (
              <SelectField
                label="Customer address"
                className="lg:col-span-2"
                value={h.customerAddressId}
                onChange={(e) => set('customerAddressId')(e.target.value)}
                options={[
                  { value: '', label: 'No address' },
                  ...customer.addresses.map((a) => ({ value: a.id, label: addressLabel(a) })),
                ]}
              />
            ) : null}
            <AutoNumberField label="Order number" />
            <TextField
              label="Order date"
              type="date"
              required
              value={h.orderDate}
              onChange={(e) => set('orderDate')(e.target.value)}
            />
            <LookupPick
              label="Currency"
              required
              spec={CURRENCY}
              value={h.currency}
              onChange={set('currency')}
            />
            <TextField
              label="Customer PO reference"
              placeholder="e.g. PO-44821"
              value={h.customerPoRef}
              onChange={(e) => set('customerPoRef')(e.target.value)}
            />
            <TextField
              label="Customer’s own reference"
              value={h.customerExternalRef}
              onChange={(e) => set('customerExternalRef')(e.target.value)}
            />
            <TextField
              label="Expected service date"
              type="date"
              value={h.expectedServiceDate}
              onChange={(e) => set('expectedServiceDate')(e.target.value)}
              error={
                h.expectedServiceDate && h.expectedServiceDate < h.orderDate
                  ? 'Before the order date.'
                  : undefined
              }
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Route"
            description="Where the work happens. The transport mode applies only to transport services."
          />
          <CardBody className="grid gap-5 sm:grid-cols-3">
            <SelectField
              label="Transport mode"
              value={h.transportMode}
              onChange={(e) => set('transportMode')(e.target.value)}
              options={[
                { value: '', label: 'From the service' },
                ...MODES.map((m) => ({ value: m, label: m })),
              ]}
            />
            <TextField
              label="Origin / location"
              value={h.originLocation}
              onChange={(e) => set('originLocation')(e.target.value)}
            />
            <TextField
              label="Destination"
              value={h.destinationLocation}
              onChange={(e) => set('destinationLocation')(e.target.value)}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Price lines"
            description={`One order can combine transport, warehouse and other services. Search a service — the price comes from the customer’s agreed rates. Amounts in ${cur}.`}
          />
          <CardBody>
            <PricedLinesTable
              caption="Sales order price lines"
              lines={lines}
              setLines={setLines}
              customerId={h.customerId}
              currency={h.currency}
              date={h.orderDate}
              manualAllowed={can('sales_order.manual_price')}
              rateLookup={can('quotation.view')}
              enabled={allowed}
            />
            <div className="mt-6 border-t border-border-subtle pt-5">
              <LinesTotals subtotal={subtotal} unpriced={unpriced} currency={cur} />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Notes" />
          <CardBody>
            <TextareaField
              label="Internal notes"
              rows={3}
              value={h.notes}
              onChange={(e) => set('notes')(e.target.value)}
            />
          </CardBody>
        </Card>

        {problem ? (
          <p role="alert" className="text-body-s font-medium text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <ErrorNote error={write.error} /> : null}

        <StickyActionBar
          summary={
            <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-body-s">
              <span>
                Total <strong className="tabular-nums">{money(subtotal, cur)}</strong>
              </span>
              <span className="text-fg-muted">
                {lines.length} line(s){unpriced ? ` · ${unpriced} not priced` : ''}
              </span>
              <span className="hidden items-center gap-1 text-caption text-fg-muted md:flex">
                <Kbd>{MOD}</Kbd>+<Kbd>S</Kbd> draft
                {canConfirm ? (
                  <>
                    {' '}
                    · <Kbd>{MOD}</Kbd>+<Kbd>Enter</Kbd> confirm
                  </>
                ) : null}
              </span>
            </p>
          }
        >
          <ShortcutsButton shortcuts={ENTRY_SHORTCUTS} />
          <ButtonLink to="/crm/sales-orders" variant="secondary">
            Cancel
          </ButtonLink>
          <Button type="submit" variant="secondary" busy={write.isPending && !confirmAfter}>
            Save draft
          </Button>
          {canConfirm ? (
            <Button
              type="button"
              icon={<CheckCircle2 aria-hidden="true" />}
              busy={write.isPending && confirmAfter}
              onClick={() => save(true)}
            >
              Confirm sales order
            </Button>
          ) : null}
        </StickyActionBar>
      </form>
    </div>
  );
}
