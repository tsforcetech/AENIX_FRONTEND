import { useNavigate, useParams } from '@tanstack/react-router';
import { CheckCircle2, Undo2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, ButtonLink } from '@/shared/ui/Button';
import { DataTable } from '@/shared/ui/DataTable';
import { LinesNote } from '@/shared/ui/LineItems';
import { DocumentForm, FormFooter, fullRow } from '@/shared/ui/DocumentForm';
import { DateField, NumberedSection, ReadOnlyField, numberedForm } from '@/shared/ui/FormExtras';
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
import {
  COM,
  CURRENCY,
  comPath,
  day,
  money,
  today,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
} from './commercial-api';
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
  savedLine,
  summarise,
  useCustomerDetail,
  type PricedLine,
} from './PricedLines';
import { SO, type SalesOrder, type SoLine } from './so-api';
import { DocEditFailureNote, FIXED_NOTE, LeaveGuard, useDocEdit } from './useDocEdit';

/**
 * New direct sales order as one document (OP006.02), laid out like the prototype's sales-order page:
 * customer, contact and address, order references and route, and the service lines priced in place —
 * POST /sales-orders with `lines` inline (CreateDirectSalesOrderRequest). "Confirm" creates it, then
 * POST /sales-orders/{id}/confirm (needs commercial.sales_order.confirm).
 */
const MODES = ['Road', 'Sea', 'Air'] as const;

export function SalesOrderEditorPage() {
  return <SalesOrderEditor />;
}

/**
 * DOC-EDIT-1: edit a draft sales order on the same full screen as New (`/crm/sales-orders/$id/edit`):
 * header and every line, then one Save. After confirmation, changes go through amendments.
 */
export function EditSalesOrderPage() {
  const { id } = useParams({ strict: false });
  const sid = String(id ?? '');
  const can = useComCan();
  const allowed = can('sales_order.manage');
  const q = useComGet<SalesOrder>(comPath('sales-orders', sid), !!sid && allowed);
  const crumbs = [
    { label: 'Sales orders', to: '/crm/sales-orders' },
    ...(q.data?.id === sid ? [{ label: q.data.orderNumber, to: `/crm/sales-orders/${sid}` }] : []),
  ];
  if (!allowed)
    return (
      <div>
        <PageHeader title="Edit sales order" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to change sales orders" />
      </div>
    );
  if (q.error)
    return (
      <div>
        <PageHeader title="Edit sales order" crumbs={crumbs} />
        <ErrorNote error={q.error} />
      </div>
    );
  const x = q.data;
  if (!x || x.id !== sid) return <StatusMessage kind="loading" title="Loading sales order…" />;
  if (x.commercialStatus !== 'Draft')
    return (
      <div>
        <PageHeader title={`Edit sales order ${x.orderNumber}`} crumbs={crumbs} />
        <StatusMessage
          kind="empty"
          title="Only a draft sales order can be changed"
          description="After confirmation, use New amendment on the sales order page."
          action={
            <ButtonLink to="/crm/sales-orders/$id" params={{ id: x.id }} variant="secondary">
              Back to sales order {x.orderNumber}
            </ButtonLink>
          }
        />
      </div>
    );
  return <SalesOrderEditor key={x.id} edit={x} />;
}

/** Line fields the screen does not edit, sent back as saved with a line PUT (UpdateSalesOrderLineRequest). */
const LINE_KEEP = [
  'billingProfileId',
  'executionMethodCode',
  'transportMode',
  'expectedServiceDate',
] as const;
/** Header fields the screen does not edit, sent back as saved with the header PUT. */
const HEADER_KEEP = [
  'projectId',
  'divisionId',
  'ownerUserId',
  'commercialTermsId',
  'paymentTermsId',
  'billingProfileId',
  'executionMethodCode',
] as const;
/** A line copied from the quotation keeps its quoted price and quantity (it can only be removed). */
const quoted = (l: SoLine) => !!l.sourceQuotationLineId;
const EMPTY_DOC = { id: '', concurrencyStamp: '', lines: [] } as unknown as SalesOrder;

function SalesOrderEditor({ edit }: { edit?: SalesOrder }) {
  const can = useComCan();
  const cost = useCostBasis(true);
  const [showCost, setShowCost] = useMarginToggle();
  const navigate = useNavigate();
  const toast = useToast();
  const write = useComWrite();
  const allowed = can('sales_order.manage');
  const canConfirm = can('sales_order.confirm');
  const companyCurrency = useCompanyCurrency();
  const [h, setH] = useState(() => ({
    orderDate: edit?.orderDate ?? today(),
    customerId: edit?.customerId ?? '',
    customerContactId: String(edit?.customerContactId ?? ''),
    customerAddressId: String(edit?.customerAddressId ?? ''),
    customerPoRef: edit?.customerPoRef ?? '',
    customerExternalRef: edit?.customerExternalRef ?? '',
    currency: edit?.currency ?? '',
    expectedServiceDate: edit?.expectedServiceDate ?? '',
    transportMode: edit?.transportMode ?? '',
    originLocation: edit?.originLocation ?? '',
    destinationLocation: edit?.destinationLocation ?? '',
    notes: edit?.notes ?? '',
  }));
  const editable = (edit?.lines ?? []).filter((l) => !quoted(l));
  const [lines, setLines] = useState<PricedLine[]>(() =>
    editable.length
      ? editable.map((l) => savedLine({ ...l, quantity: l.orderedQuantity }))
      : edit?.lines.length
        ? []
        : [blankLine()],
  );
  /** Quotation lines still on the order (a removed one is deleted when saved). */
  const [keptQuoted, setKeptQuoted] = useState<string[]>(() =>
    (edit?.lines ?? []).filter(quoted).map((l) => l.id),
  );
  const [confirmAfter, setConfirmAfter] = useState(false);
  // A saved order keeps its contact and address: the customer defaults are not applied again.
  const [filledFor, setFilledFor] = useState(edit?.customerId ?? '');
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

  const priced = summarise(lines);
  // Kept quotation lines (edit) count in the total as saved.
  const keptTotal = (edit?.lines ?? [])
    .filter((l) => quoted(l) && keptQuoted.includes(l.id))
    .reduce((t, l) => t + Number(l.lineNetAmount ?? l.commercialAmount ?? 0), 0);
  const subtotal = priced.subtotal + keptTotal;
  const unpriced = priced.unpriced;

  // The editor's checks (unchanged rules), per field so they show as you go and in the summary.
  const rules = (andConfirm: boolean) => ({
    customerId: !h.customerId && 'Choose the customer.',
    currency: !currency && 'Choose the currency.',
    expectedServiceDate:
      !!h.expectedServiceDate &&
      h.expectedServiceDate < h.orderDate &&
      'The expected service date cannot be before the order date.',
    ...(edit && !lines.length && keptQuoted.length
      ? {}
      : lineRules(lines, andConfirm, can('quotation.view'))),
  });
  const v = useFormValidation(rules(confirmAfter), { serverError: write.error });
  const dirty = useDirty({
    h,
    keptQuoted,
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

  // DOC-EDIT-1: one Save for a saved order — header PUT, line DELETEs, PUTs and POSTs in turn.
  const saved = edit ?? EMPTY_DOC;
  const headerValues = {
    customerContactId: h.customerContactId || null,
    customerAddressId: h.customerAddressId || null,
    customerPoRef: h.customerPoRef.trim() || null,
    customerExternalRef: h.customerExternalRef.trim() || null,
    expectedServiceDate: h.expectedServiceDate || null,
    transportMode: h.transportMode || null,
    originLocation: h.originLocation.trim() || null,
    destinationLocation: h.destinationLocation.trim() || null,
    notes: h.notes.trim() || null,
  };
  const lineOf = (id?: string) => saved.lines.find((x) => x.id === id);
  const de = useDocEdit<SalesOrder>({
    doc: saved,
    path: comPath('sales-orders', saved.id),
    lines,
    setLines,
    headerSnap: JSON.stringify(headerValues),
    // The line PUT cannot change the service: a row given another service replaces its line.
    idOf: (l) => {
      const was = l.savedId ? lineOf(l.savedId) : undefined;
      return was && was.serviceId !== l.serviceId ? undefined : l.savedId;
    },
    keptIds: keptQuoted,
    build: {
      header: (stamp, doc) => ({
        method: 'put',
        path: comPath('sales-orders', saved.id),
        body: {
          ...Object.fromEntries(HEADER_KEEP.map((k) => [k, doc[k] ?? null])),
          ...headerValues,
          concurrencyStamp: stamp,
        },
      }),
      remove: (id, stamp) => ({
        method: 'delete',
        path: withQuery(comPath('sales-orders', saved.id, `/lines/${encodeURIComponent(id)}`), {
          concurrencyStamp: stamp,
        }),
      }),
      update: (l, existing, stamp) => ({
        method: 'put',
        path: comPath('sales-orders', saved.id, `/lines/${encodeURIComponent(existing.id)}`),
        body: {
          ...Object.fromEntries(LINE_KEEP.map((k) => [k, existing[k] ?? null])),
          description: l.description.trim(),
          orderedQuantity: Number(l.quantity),
          unitOfMeasure: l.uom,
          ...linePricing(l),
          remarks: l.remarks.trim() || null,
          concurrencyStamp: stamp,
        },
      }),
      add: (l, stamp) => ({
        method: 'post',
        path: comPath('sales-orders', saved.id, '/lines'),
        body: {
          line: {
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
          },
          concurrencyStamp: stamp,
        },
      }),
    },
    label: (l, n) => `Line ${n} – ${l.description.trim() || 'new line'}`,
    removedLabel: (x) => `Remove ${x?.description ?? 'line'}`,
    onSaved: (changed) => {
      toast({ title: changed ? 'Sales order saved' : 'No changes to save' });
      void navigate({ to: '/crm/sales-orders/$id', params: { id: saved.id } });
    },
  });

  const save = (andConfirm: boolean) => {
    if (write.isPending || de.busy) return;
    setConfirmAfter(andConfirm);
    if (!v.validate(rules(andConfirm))) return;
    if (edit) {
      de.save();
      return;
    }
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
  const title = edit ? `Edit sales order ${edit.orderNumber}` : 'New sales order';
  const crumbs = [
    { label: 'Sales orders', to: '/crm/sales-orders' },
    ...(edit ? [{ label: edit.orderNumber, to: `/crm/sales-orders/${edit.id}` }] : []),
  ];
  const quotedLines = (edit?.lines ?? []).filter(quoted);
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title={title} crumbs={crumbs} />
      {edit ? (
        <>
          <LeaveGuard when={() => dirty && !de.saved.current} />
          <LinesNote>
            Change the details and lines here, then Save once. Removed lines are deleted and new lines added
            when you save. Saved prices stay as they are unless you change the service, unit, quantity or
            price.
          </LinesNote>
        </>
      ) : null}
      <DocumentForm
        aria-label={edit ? 'Edit sales order' : 'New sales order'}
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
            {de.failure ? <DocEditFailureNote f={de.failure} /> : null}
            <FormFooter
              // Edit: leaving with changes is asked by LeaveGuard (also for the menu and Back).
              dirty={!edit && dirty && !write.isSuccess}
              saveDraft={
                edit
                  ? { label: de.busyLabel ?? 'Save', submit: true, busy: de.busy }
                  : { label: 'Save as draft', submit: true, busy: write.isPending && !confirmAfter }
              }
              primary={
                !edit && canConfirm
                  ? {
                      label: 'Save and confirm',
                      icon: <CheckCircle2 aria-hidden="true" />,
                      busy: write.isPending && confirmAfter,
                      onClick: () => save(true),
                      title: 'Saves the order and confirms it',
                    }
                  : undefined
              }
              cancel={
                edit ? { to: '/crm/sales-orders/$id', params: { id: edit.id } } : { to: '/crm/sales-orders' }
              }
              extra={<ShortcutsButton shortcuts={DOCUMENT_SHORTCUTS} />}
              summary={
                <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <span>
                    Total <strong className="tabular-nums">{money(subtotal, cur)}</strong>
                  </span>
                  <span className="text-fg-muted">
                    {lines.length + keptQuoted.length}{' '}
                    {lines.length + keptQuoted.length === 1 ? 'line' : 'lines'}
                    {unpriced ? ` · ${unpriced} not priced` : ''}
                  </span>
                </p>
              }
            />
          </div>
        }
      >
        <NumberedSection title="Customer">
          {edit ? (
            <ReadOnlyField
              label="Customer"
              className={fullRow}
              value={edit.customerName ?? edit.customerCode ?? ''}
              hint={FIXED_NOTE}
            />
          ) : (
            <CustomerPick
              required
              value={h.customerId}
              error={v.error('customerId')}
              onChange={(x) =>
                setH((o) => ({ ...o, customerId: x, customerContactId: '', customerAddressId: '' }))
              }
            />
          )}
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
          {edit ? (
            <>
              <ReadOnlyField label="Order number" value={edit.orderNumber} hint={FIXED_NOTE} />
              <ReadOnlyField label="Order date" value={day(edit.orderDate)} hint={FIXED_NOTE} />
              <ReadOnlyField label="Currency" value={edit.currency} hint={FIXED_NOTE} />
            </>
          ) : (
            <>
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
            </>
          )}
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
          {quotedLines.length ? (
            <div className="space-y-2">
              <LinesNote>
                These lines come from quotation {edit?.quotationNumber ?? ''}, so their price and quantity
                stay as quoted. Remove one and add the service below if it needs to change.
              </LinesNote>
              <DataTable
                caption="Lines from the quotation"
                rows={quotedLines}
                rowKey={(l) => l.id}
                emptyTitle="No quoted lines"
                columns={[
                  {
                    key: 'd',
                    header: 'Item / service details',
                    cell: (l) => (
                      <span className={keptQuoted.includes(l.id) ? '' : 'text-fg-muted line-through'}>
                        {l.description}
                      </span>
                    ),
                  },
                  { key: 'q', header: 'Quantity', cell: (l) => `${l.orderedQuantity} ${l.unitOfMeasure}` },
                  {
                    key: 'a',
                    header: 'Amount',
                    align: 'right',
                    cell: (l) => money(l.lineNetAmount ?? l.commercialAmount, l.currency),
                  },
                  {
                    key: 'x',
                    header: <span className="sr-only">Line actions</span>,
                    align: 'right',
                    cell: (l) =>
                      keptQuoted.includes(l.id) ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={<Trash2 aria-hidden="true" />}
                          aria-label={`Remove ${l.description}`}
                          onClick={() => setKeptQuoted((k) => k.filter((x) => x !== l.id))}
                        >
                          Remove
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={<Undo2 aria-hidden="true" />}
                          aria-label={`Keep ${l.description}`}
                          onClick={() => setKeptQuoted((k) => [...k, l.id])}
                        >
                          Keep
                        </Button>
                      ),
                  },
                ]}
              />
            </div>
          ) : null}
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
