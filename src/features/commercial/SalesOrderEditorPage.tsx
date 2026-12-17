import { useNavigate } from '@tanstack/react-router';
import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { DocumentForm, FormFooter, fullRow } from '@/shared/ui/DocumentForm';
import { DateField, NumberedSection, numberedForm } from '@/shared/ui/FormExtras';
import { SelectField, TextField, TextareaField } from '@/shared/ui/Field';
import { useDirty, useFormValidation } from '@/shared/ui/FormValidation';
import { PageHeader } from '@/shared/ui/PageHeader';
import { DOCUMENT_SHORTCUTS, ShortcutsButton, useFormShortcuts } from '@/shared/ui/shortcuts';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { mutateNumbered } from '@/features/ops-shared/ops-ui';
import { COM, CURRENCY, money, today, useComCan, useComWrite } from './commercial-api';
import { CustomerPick } from './CustomerPick';
import { CostMarginPanel, useMarginToggle } from './CostMargin';
import { useCostBasis } from './line-cost';
import { billingAddress, primaryContact, useCompanyCurrency } from './entry-defaults';
import {
  CustomerCard,
  LinesTotals,
  PricedLinesTable,
  marginLines,
  addressLabel,
  blankLine,
  linePricing,
  lineRules,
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
  const cost = useCostBasis(true);
  const [showCost, setShowCost] = useMarginToggle();
  const navigate = useNavigate();
  const toast = useToast();
  const write = useComWrite();
  const allowed = can('sales_order.manage');
  const canConfirm = can('sales_order.confirm');
  const companyCurrency = useCompanyCurrency();
  const [h, setH] = useState({
    orderDate: today(),
    customerId: '',
    customerContactId: '',
    customerAddressId: '',
    customerPoRef: '',
    customerExternalRef: '',
    currency: '',
    expectedServiceDate: '',
    transportMode: '',
    originLocation: '',
    destinationLocation: '',
    notes: '',
  });
  const [lines, setLines] = useState<PricedLine[]>(() => [blankLine()]);
  const [confirmAfter, setConfirmAfter] = useState(false);
  const [filledFor, setFilledFor] = useState('');
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));
  const currency = h.currency || companyCurrency;

  const customer = useCustomerDetail(h.customerId, allowed);
  // When a newly chosen customer loads, default the primary contact and the default billing address
  // (CustomerDto.contacts / addresses; once per customer). CustomerDto has no currency or salesperson.
  const c = customer.data;
  if (c && filledFor !== c.id) {
    setFilledFor(c.id);
    const contact = primaryContact(customer.contacts);
    const address = billingAddress(customer.addresses);
    setH((o) => ({ ...o, customerContactId: contact?.id ?? '', customerAddressId: address?.id ?? '' }));
  }

  const { subtotal, unpriced } = summarise(lines);

  // The editor's checks (unchanged rules), per field so they show as you go and in the summary.
  const rules = (andConfirm: boolean) => ({
    customerId: !h.customerId && 'Choose the customer.',
    currency: !currency && 'Choose the currency.',
    expectedServiceDate:
      !!h.expectedServiceDate &&
      h.expectedServiceDate < h.orderDate &&
      'The expected service date cannot be before the order date.',
    ...lineRules(lines, andConfirm, can('quotation.view')),
  });
  const v = useFormValidation(rules(confirmAfter), { serverError: write.error });
  const dirty = useDirty({
    h,
    lines: lines.map((l) => [
      l.serviceId,
      l.description,
      l.quantity,
      l.uom,
      l.mode,
      l.manualPrice,
      l.reason,
      l.remarks,
    ]),
  });

  const save = (andConfirm: boolean) => {
    if (write.isPending) return;
    setConfirmAfter(andConfirm);
    if (!v.validate(rules(andConfirm))) return;
    const body = {
      orderDate: h.orderDate,
      customerId: h.customerId,
      customerContactId: h.customerContactId || null,
      customerAddressId: h.customerAddressId || null,
      customerPoRef: h.customerPoRef.trim() || null,
      customerExternalRef: h.customerExternalRef.trim() || null,
      contractId: null,
      projectId: null,
      currency,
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
        currency,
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

  // Ctrl/⌘+S, Ctrl/⌘+Enter and Esc come from the footer; Alt+N still adds a line.
  useFormShortcuts({ onAddLine: () => setLines((ls) => [...ls, blankLine()]) });

  if (!allowed)
    return (
      <div>
        <PageHeader title="New sales order" crumbs={[{ label: 'Sales orders', to: '/crm/sales-orders' }]} />
        <StatusMessage kind="denied" title="You do not have permission to create sales orders" />
      </div>
    );

  const cur = currency;
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title="New sales order" crumbs={[{ label: 'Sales orders', to: '/crm/sales-orders' }]} />
      <DocumentForm
        aria-label="New sales order"
        className={numberedForm}
        {...v.formProps}
        errorSummary={v.summary}
        onSubmit={(e) => {
          e.preventDefault();
          save(false);
        }}
        footer={
          <div className="mt-5 space-y-3">
            {write.error && !v.items.length ? <ErrorNote error={write.error} /> : null}
            <FormFooter
              dirty={dirty && !write.isSuccess}
              saveDraft={{ label: 'Save as draft', submit: true, busy: write.isPending && !confirmAfter }}
              primary={
                canConfirm
                  ? {
                      label: 'Save and confirm',
                      icon: <CheckCircle2 aria-hidden="true" />,
                      busy: write.isPending && confirmAfter,
                      onClick: () => save(true),
                      title: 'Saves the order and confirms it',
                    }
                  : undefined
              }
              cancel={{ to: '/crm/sales-orders' }}
              extra={<ShortcutsButton shortcuts={DOCUMENT_SHORTCUTS} />}
              summary={
                <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <span>
                    Total <strong className="tabular-nums">{money(subtotal, cur)}</strong>
                  </span>
                  <span className="text-fg-muted">
                    {lines.length} {lines.length === 1 ? 'line' : 'lines'}
                    {unpriced ? ` · ${unpriced} not priced` : ''}
                  </span>
                </p>
              }
            />
          </div>
        }
      >
        <NumberedSection title="Customer">
          <CustomerPick
            required
            value={h.customerId}
            error={v.error('customerId')}
            onChange={(x) =>
              setH((o) => ({ ...o, customerId: x, customerContactId: '', customerAddressId: '' }))
            }
          />
          {customer.data ? (
            <div className={fullRow}>
              <CustomerCard c={customer.data} />
            </div>
          ) : null}
          {customer.contacts.length ? (
            <SelectField
              label="Contact person"
              name="customerContactId"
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
              name="customerAddressId"
              value={h.customerAddressId}
              onChange={(e) => set('customerAddressId')(e.target.value)}
              options={[
                { value: '', label: 'No address' },
                ...customer.addresses.map((a) => ({ value: a.id, label: addressLabel(a) })),
              ]}
            />
          ) : null}
        </NumberedSection>

        <NumberedSection title="Details">
          <AutoNumberField label="Order number" />
          <DateField
            label="Order date"
            name="orderDate"
            required
            value={h.orderDate}
            onChange={set('orderDate')}
          />
          <LookupPick
            label="Currency"
            name="currency"
            required
            spec={CURRENCY}
            value={currency}
            error={v.error('currency')}
            onChange={set('currency')}
          />
          <DateField
            label="Expected service date"
            name="expectedServiceDate"
            value={h.expectedServiceDate}
            onChange={set('expectedServiceDate')}
            error={v.error('expectedServiceDate')}
          />
          <TextField
            label="Customer PO reference"
            name="customerPoRef"
            placeholder="e.g. PO-44821"
            value={h.customerPoRef}
            onChange={(e) => set('customerPoRef')(e.target.value)}
          />
          <TextField
            label="Customer’s own reference"
            name="customerExternalRef"
            value={h.customerExternalRef}
            onChange={(e) => set('customerExternalRef')(e.target.value)}
          />
        </NumberedSection>

        <NumberedSection
          title="Route"
          description="Where the work happens. The transport mode applies only to transport services."
        >
          <SelectField
            label="Transport mode"
            name="transportMode"
            className={fullRow}
            value={h.transportMode}
            onChange={(e) => set('transportMode')(e.target.value)}
            options={[
              { value: '', label: 'From the service' },
              ...MODES.map((m) => ({ value: m, label: m })),
            ]}
          />
          <TextField
            label="Origin / location"
            name="originLocation"
            value={h.originLocation}
            onChange={(e) => set('originLocation')(e.target.value)}
          />
          <TextField
            label="Destination"
            name="destinationLocation"
            value={h.destinationLocation}
            onChange={(e) => set('destinationLocation')(e.target.value)}
          />
        </NumberedSection>

        <NumberedSection
          wide
          title="Items"
          description={`One order can combine transport, warehouse and other services. The price comes from the customer’s agreed rates. Amounts in ${cur}.`}
        >
          <PricedLinesTable
            caption="Sales order price lines"
            lines={lines}
            setLines={setLines}
            customerId={h.customerId}
            currency={currency}
            date={h.orderDate}
            manualAllowed={can('sales_order.manual_price')}
            rateLookup={can('quotation.view')}
            enabled={allowed}
            fieldError={v.error}
            costBasis={cost.basis}
            showCost={cost.visible && showCost}
          />
          <LinesTotals subtotal={subtotal} unpriced={unpriced} currency={cur} />
          {cost.visible ? (
            <CostMarginPanel
              basis={cost.basis}
              loading={cost.loading}
              lines={marginLines(lines)}
              currency={currency}
              date={h.orderDate}
              show={showCost}
              onShow={setShowCost}
            />
          ) : null}
        </NumberedSection>

        <NumberedSection title="Notes">
          <TextareaField
            label="Internal notes"
            name="notes"
            rows={3}
            value={h.notes}
            onChange={(e) => set('notes')(e.target.value)}
          />
        </NumberedSection>
      </DocumentForm>
    </div>
  );
}
