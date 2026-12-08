import { useNavigate } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Button } from '@/shared/ui/Button';
import type { ComboOption } from '@/shared/ui/Combobox';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { useLookup } from '@/features/master-data/master-api';
import { ActionDialog, newIdempotencyKey, type ActionSpec } from '@/features/ops-shared/ops-ui';
import {
  LineGrid,
  LookupPick,
  checkLines,
  toLines,
  type GridCol,
  type GridValue,
} from '@/features/ops-shared/LineGrid';
import { rememberDoc } from './recent';
import {
  CONDITIONS,
  CUSTOMER,
  OPERATOR_TYPES,
  VENDOR,
  WAREHOUSE,
  WH,
  WH_PERM,
  isoOrNull,
  useLocations,
  useProducts,
  useWhWrite,
  words,
  type Detail,
  type Product,
} from './wh-api';

/** Shell for a document form with header fields and a line grid. */
export function DocDialog({
  open,
  onClose,
  title,
  description,
  children,
  submitLabel,
  pending,
  error,
  problem,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  problem?: string;
  onSubmit: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description} size="xl">
      <form
        noValidate
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {children}
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {error ? <ErrorNote error={error} /> : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving…' : submitLabel}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export const conditionOptions: ComboOption[] = CONDITIONS.map((c) => ({ value: c, label: words(c) }));

export function useUomOptions(): ComboOption[] {
  const q = useLookup('uoms', 'code', true);
  return (q.data?.options ?? []).filter((o) => !o.inactive).map((o) => ({ value: o.value, label: o.label }));
}

export const skuOptions = (products: Product[] | undefined): ComboOption[] =>
  (products ?? [])
    .filter((p) => p.isActive)
    .map((p) => ({
      value: p.customerSku,
      label: p.customerSku,
      hint: p.description,
      keywords: p.description,
    }));

/** When a SKU is picked, default the line's unit to the product's base unit. */
export function withSkuDefaults(rows: GridValue[], products: Product[] | undefined, uomKey: string) {
  return rows.map((r) => {
    if (r[uomKey]) return r;
    const p = products?.find((x) => x.customerSku === r.customerSku);
    return p ? { ...r, [uomKey]: p.baseUomCode } : r;
  });
}

const bool = (label: string, v: boolean, set: (b: boolean) => void, hint?: string) => (
  <label className="flex items-start gap-2 text-body-s">
    <input type="checkbox" className="mt-0.5 size-4" checked={v} onChange={(e) => set(e.target.checked)} />
    <span>
      {label}
      {hint ? <span className="block text-caption text-fg-muted">{hint}</span> : null}
    </span>
  </label>
);
export { bool as CheckRow };

/** "New product" inline: CreateProductRequest for the chosen customer (create-or-resolve on the server). */
export function NewProductButton({ customerId }: { customerId: string }) {
  const { principal } = useSession();
  const write = useWhWrite();
  const [action, setAction] = useState<ActionSpec>();
  if (!hasPermission(principal, WH_PERM('manage'))) return null;
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        icon={<Plus aria-hidden="true" />}
        disabled={!customerId}
        onClick={() =>
          setAction({
            title: 'New product (SKU)',
            description: 'Products belong to the customer who owns the stock. An existing SKU is reused.',
            schema: 'CreateProductRequest',
            include: [
              'customerSku',
              'description',
              'baseUomCode',
              'barcode',
              'trackBatch',
              'trackExpiry',
              'trackSerial',
              'weightKg',
              'lengthCm',
              'widthCm',
              'heightCm',
              'hsCode',
              'originCountryCode',
            ],
            required: ['customerSku', 'description', 'baseUomCode'],
            lookups: { baseUomCode: { resource: 'uoms', value: 'code' } },
            extra: { stockOwnerCustomerId: customerId },
            path: `${WH}/masters/products`,
            submitLabel: 'Save product',
            done: 'Product saved',
          })
        }
      >
        New product
      </Button>
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </>
  );
}

/** POST /product-lists — the customer's advance list of goods expected at the warehouse. */
export function ProductListForm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const write = useWhWrite();
  const uoms = useUomOptions();
  const [h, setH] = useState({
    customerId: '',
    warehouseId: '',
    plNumber: '',
    shipmentReference: '',
    expectedArrivalUtc: '',
    containerNumber: '',
    customerExternalRef: '',
    remarks: '',
  });
  const [confirm, setConfirm] = useState(true);
  const products = useProducts(h.customerId);
  const blank: GridValue = {
    customerSku: '',
    expectedQuantity: '',
    sourceUomCode: '',
    expectedBatchLot: '',
    expectedExpiryDate: '',
    expectedConditionCode: 'GOOD',
  };
  const [rows, setRows] = useState<GridValue[]>([blank]);
  const [errors, setErrors] = useState<Record<number, string>>();
  const [problem, setProblem] = useState<string>();
  const [key] = useState(newIdempotencyKey);
  const cols: GridCol[] = [
    {
      key: 'customerSku',
      label: 'SKU',
      kind: 'pick',
      options: skuOptions(products.data),
      required: true,
      width: '28%',
    },
    { key: 'expectedQuantity', label: 'Quantity', kind: 'number', required: true, width: '12%' },
    { key: 'sourceUomCode', label: 'Unit', kind: 'pick', options: uoms, required: true, width: '14%' },
    { key: 'expectedBatchLot', label: 'Batch / lot' },
    { key: 'expectedExpiryDate', label: 'Expiry', kind: 'date' },
    { key: 'expectedConditionCode', label: 'Condition', kind: 'pick', options: conditionOptions },
  ];
  const set = (k: keyof typeof h) => (v: string) => setH((x) => ({ ...x, [k]: v }));
  const submit = () => {
    setProblem(undefined);
    if (!h.customerId || !h.warehouseId) return setProblem('Choose the customer and the warehouse.');
    const errs = checkLines(rows, cols, ['expectedQuantity']);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    write.mutate(
      {
        method: 'post',
        path: `${WH}/product-lists`,
        body: {
          customerId: h.customerId,
          warehouseId: h.warehouseId,
          plNumber: h.plNumber.trim() || null,
          shipmentReference: h.shipmentReference.trim() || null,
          expectedArrivalUtc: isoOrNull(h.expectedArrivalUtc),
          containerNumber: h.containerNumber.trim() || null,
          customerExternalRef: h.customerExternalRef.trim() || null,
          remarks: h.remarks.trim() || null,
          confirmImmediately: confirm,
          idempotencyKey: key,
          lines: toLines(rows, cols).map((l) => ({
            ...l,
            expectedConditionCode: l.expectedConditionCode ?? 'GOOD',
          })),
        },
      },
      {
        onSuccess: (r) => {
          const d = r as unknown as Detail | undefined;
          toast({ title: 'Product list saved' });
          onClose();
          if (d?.header?.id)
            void navigate({ to: '/ops/warehouse/product-lists/$id', params: { id: d.header.id } });
        },
      },
    );
  };
  return (
    <DocDialog
      open={open}
      onClose={onClose}
      title="New product list"
      description="The goods the customer expects to deliver. Receipts (GRNs) are checked against it."
      submitLabel="Save product list"
      pending={write.isPending}
      error={write.error}
      problem={problem}
      onSubmit={submit}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <LookupPick
          label="Customer (stock owner)"
          spec={CUSTOMER}
          required
          value={h.customerId}
          onChange={set('customerId')}
        />
        <LookupPick
          label="Warehouse"
          spec={WAREHOUSE}
          required
          value={h.warehouseId}
          onChange={set('warehouseId')}
        />
        <TextField
          label="Product list number"
          value={h.plNumber}
          onChange={(e) => set('plNumber')(e.target.value)}
          hint="Leave blank to number it automatically."
        />
        <TextField
          label="Shipment reference"
          value={h.shipmentReference}
          onChange={(e) => set('shipmentReference')(e.target.value)}
        />
        <TextField
          label="Expected arrival"
          type="datetime-local"
          value={h.expectedArrivalUtc}
          onChange={(e) => set('expectedArrivalUtc')(e.target.value)}
        />
        <TextField
          label="Container number"
          value={h.containerNumber}
          onChange={(e) => set('containerNumber')(e.target.value)}
        />
        <TextField
          label="Customer reference"
          value={h.customerExternalRef}
          onChange={(e) => set('customerExternalRef')(e.target.value)}
        />
        <div className="sm:col-span-2">
          <TextareaField
            label="Remarks"
            rows={1}
            value={h.remarks}
            onChange={(e) => set('remarks')(e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-body font-semibold">Expected goods</h3>
          <NewProductButton customerId={h.customerId} />
        </div>
        {!h.customerId ? (
          <p className="text-body-s text-fg-muted">
            Choose the customer first — SKUs are listed per customer.
          </p>
        ) : null}
        <LineGrid
          caption="Expected goods"
          cols={cols}
          rows={rows}
          blank={blank}
          errors={errors}
          onChange={(r) => setRows(withSkuDefaults(r, products.data, 'sourceUomCode'))}
        />
      </div>
      {bool(
        'Confirm now',
        confirm,
        setConfirm,
        'A confirmed list is ready for receiving. Leave unticked to keep it as a draft.',
      )}
    </DocDialog>
  );
}

/** POST /grns — a goods receipt reported by the warehouse or its operating vendor. */
export function GrnForm({
  open,
  onClose,
  fromPl,
}: {
  open: boolean;
  onClose: () => void;
  /** Receive against a product list: header and lines are taken from it. */
  fromPl?: Detail;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const write = useWhWrite();
  const uoms = useUomOptions();
  const plh = fromPl?.header;
  const [h, setH] = useState({
    customerId: String(plh?.customerId ?? ''),
    warehouseId: String(plh?.warehouseId ?? ''),
    operatorType: 'Internal',
    operatorVendorId: '',
    grnNumber: '',
    vendorGrnReference: '',
    shipmentReference: String(plh?.shipmentReference ?? ''),
    receiptDateUtc: '',
  });
  const [goodsBeforePl, setGoodsBeforePl] = useState(false);
  const products = useProducts(h.customerId);
  const locations = useLocations(h.warehouseId);
  const locOptions = (locations.data ?? [])
    .filter((l) => l.isActive)
    .map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }));
  const blank: GridValue = {
    customerSku: '',
    reportedActualQuantity: '',
    reportedGoodQuantity: '',
    reportedDamagedQuantity: '0',
    reportedOtherConditionQuantity: '0',
    sourceUomCode: '',
    actualBatchLot: '',
    actualExpiryDate: '',
    warehouseLocationId: '',
    productListLineId: '',
  };
  const [rows, setRows] = useState<GridValue[]>(() =>
    fromPl?.lines.length
      ? fromPl.lines.map((l) => ({
          ...blank,
          customerSku: String(l.customerSku ?? ''),
          reportedActualQuantity: String(l.expectedQuantity ?? ''),
          reportedGoodQuantity: String(l.expectedQuantity ?? ''),
          sourceUomCode: String(l.sourceUomCode ?? ''),
          actualBatchLot: String(l.expectedBatchLot ?? ''),
          actualExpiryDate: String(l.expectedExpiryDate ?? ''),
          productListLineId: String(l.id ?? ''),
        }))
      : [blank],
  );
  const [errors, setErrors] = useState<Record<number, string>>();
  const [problem, setProblem] = useState<string>();
  const [key] = useState(newIdempotencyKey);
  const cols: GridCol[] = [
    {
      key: 'customerSku',
      label: 'SKU',
      kind: 'pick',
      options: skuOptions(products.data),
      required: true,
      readOnly: !!fromPl,
      width: '20%',
    },
    { key: 'reportedActualQuantity', label: 'Received', kind: 'number', required: true },
    { key: 'reportedGoodQuantity', label: 'Good', kind: 'number' },
    { key: 'reportedDamagedQuantity', label: 'Damaged', kind: 'number' },
    { key: 'reportedOtherConditionQuantity', label: 'Other', kind: 'number' },
    { key: 'sourceUomCode', label: 'Unit', kind: 'pick', options: uoms, required: true },
    { key: 'actualBatchLot', label: 'Batch / lot' },
    { key: 'actualExpiryDate', label: 'Expiry', kind: 'date' },
    { key: 'warehouseLocationId', label: 'Location', kind: 'pick', options: locOptions },
  ];
  const set = (k: keyof typeof h) => (v: string) => setH((x) => ({ ...x, [k]: v }));
  const submit = () => {
    setProblem(undefined);
    if (!h.warehouseId) return setProblem('Choose the warehouse.');
    if (h.operatorType === 'Vendor' && !h.operatorVendorId)
      return setProblem('Choose the vendor that operates the warehouse.');
    const errs = checkLines(rows, cols, ['reportedActualQuantity']);
    rows.forEach((r, i) => {
      if (errs[i]) return;
      const n = (k: string) => Number(r[k] || 0);
      const good =
        r.reportedGoodQuantity === ''
          ? n('reportedActualQuantity') - n('reportedDamagedQuantity') - n('reportedOtherConditionQuantity')
          : n('reportedGoodQuantity');
      if ([good, n('reportedDamagedQuantity'), n('reportedOtherConditionQuantity')].some((x) => x < 0))
        errs[i] = 'Quantities cannot be negative.';
      else if (
        good + n('reportedDamagedQuantity') + n('reportedOtherConditionQuantity') !==
        n('reportedActualQuantity')
      )
        errs[i] = 'Good + damaged + other must equal the quantity received.';
    });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    write.mutate(
      {
        method: 'post',
        path: `${WH}/grns`,
        body: {
          warehouseId: h.warehouseId,
          customerId: h.customerId || null,
          operatorType: h.operatorType,
          operatorVendorId: h.operatorType === 'Vendor' ? h.operatorVendorId : null,
          grnNumber: h.grnNumber.trim() || null,
          vendorGrnReference: h.vendorGrnReference.trim() || null,
          shipmentReference: h.shipmentReference.trim() || null,
          receiptDateUtc: isoOrNull(h.receiptDateUtc),
          jobId: plh?.jobId ?? null,
          jobServiceLineId: plh?.jobServiceLineId ?? null,
          isGoodsBeforePl: goodsBeforePl,
          idempotencyKey: key,
          lines: rows.map((r) => {
            const [l] = toLines([r], cols);
            const actual = Number(r.reportedActualQuantity);
            return {
              ...l,
              customerSku: r.customerSku,
              reportedGoodQuantity:
                r.reportedGoodQuantity === ''
                  ? actual -
                    Number(r.reportedDamagedQuantity || 0) -
                    Number(r.reportedOtherConditionQuantity || 0)
                  : Number(r.reportedGoodQuantity),
              reportedDamagedQuantity: Number(r.reportedDamagedQuantity || 0),
              reportedOtherConditionQuantity: Number(r.reportedOtherConditionQuantity || 0),
              actualConditionCode: 'GOOD',
              productListLineId: r.productListLineId || null,
            };
          }),
        },
      },
      {
        onSuccess: (r) => {
          const d = r as unknown as Detail | undefined;
          toast({ title: 'Goods receipt recorded' });
          onClose();
          if (d?.header?.id) {
            rememberDoc('grns', d.header.id, d.header.grnNumber);
            void navigate({ to: '/ops/warehouse/grns/$id', params: { id: d.header.id } });
          }
        },
      },
    );
  };
  return (
    <DocDialog
      open={open}
      onClose={onClose}
      title={fromPl ? `Receive goods for ${String(plh?.plNumber ?? '')}` : 'New goods receipt (GRN)'}
      description="Record what physically arrived. Stock is added only when the receipt is verified and posted."
      submitLabel="Record receipt"
      pending={write.isPending}
      error={write.error}
      problem={problem}
      onSubmit={submit}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        {fromPl ? null : (
          <>
            <LookupPick
              label="Customer (stock owner)"
              spec={CUSTOMER}
              value={h.customerId}
              onChange={set('customerId')}
              hint="Needed before the receipt can be verified."
            />
            <LookupPick
              label="Warehouse"
              spec={WAREHOUSE}
              required
              value={h.warehouseId}
              onChange={set('warehouseId')}
            />
          </>
        )}
        <PickField
          label="Operated by"
          required
          options={OPERATOR_TYPES.map((o) => ({
            value: o,
            label: o === 'Internal' ? 'Our staff' : 'Warehouse vendor',
          }))}
          value={h.operatorType}
          onChange={set('operatorType')}
        />
        {h.operatorType === 'Vendor' ? (
          <LookupPick
            label="Operating vendor"
            spec={VENDOR}
            required
            value={h.operatorVendorId}
            onChange={set('operatorVendorId')}
          />
        ) : null}
        <TextField
          label="GRN number"
          value={h.grnNumber}
          onChange={(e) => set('grnNumber')(e.target.value)}
          hint="Leave blank to number it automatically."
        />
        <TextField
          label="Vendor GRN reference"
          value={h.vendorGrnReference}
          onChange={(e) => set('vendorGrnReference')(e.target.value)}
        />
        <TextField
          label="Shipment reference"
          value={h.shipmentReference}
          onChange={(e) => set('shipmentReference')(e.target.value)}
        />
        <TextField
          label="Received at"
          type="datetime-local"
          value={h.receiptDateUtc}
          onChange={(e) => set('receiptDateUtc')(e.target.value)}
          hint="Blank = now."
        />
      </div>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-body font-semibold">Goods received</h3>
          {fromPl ? null : <NewProductButton customerId={h.customerId} />}
        </div>
        <p className="text-caption text-fg-muted">
          Leave “Good” blank to count everything not damaged or other as good.
        </p>
        <LineGrid
          caption="Goods received"
          cols={cols}
          rows={rows}
          blank={fromPl ? undefined : blank}
          errors={errors}
          onChange={(r) => setRows(withSkuDefaults(r, products.data, 'sourceUomCode'))}
        />
      </div>
      {fromPl
        ? null
        : bool(
            'Goods arrived before a product list',
            goodsBeforePl,
            setGoodsBeforePl,
            'Raises a discrepancy for follow-up.',
          )}
    </DocDialog>
  );
}
