import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { api } from '@/shared/api/http';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { DataTable } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';
import { ListPage } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import type { LookupSpec } from '@/features/master-data/registry';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { ActionDialog, d, type ActionSpec } from '@/features/ops-shared/ops-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { CheckRow, useUomOptions } from './WhForms';
import {
  PRODUCTS,
  productPath,
  useBalances,
  useItems,
  useLots,
  useStockCan,
  type ItemMaster,
  type StockBalance,
} from './stock-api';
import {
  blankLevel,
  fmt,
  packFormFrom,
  packFormProblems,
  packLevelsToSave,
  packSummary,
  palletTotal,
  sumOf,
  type LevelForm,
  type PackForm,
} from './stock-logic';
import { CUSTOMER, WH_PERM, useWhWrite, whKey } from './wh-api';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';

const COUNTRY: LookupSpec = { resource: 'countries', value: 'isoAlpha2' };

const tracks = (p: ItemMaster) =>
  [p.trackBatch ? 'Batch' : '', p.trackExpiry ? 'Expiry' : '', p.trackSerial ? 'Serial' : '']
    .filter(Boolean)
    .join(', ') || '—';

const size = (p: { lengthCm?: unknown; widthCm?: unknown; heightCm?: unknown }) =>
  p.lengthCm && p.widthCm && p.heightCm ? `${fmt(p.lengthCm)}×${fmt(p.widthCm)}×${fmt(p.heightCm)} cm` : '—';

const kg = (v: unknown) => (v == null || v === '' ? '—' : `${fmt(v)} kg`);

/** On hand of one item from its server balances: one line shows the server's split, more show the total. */
export function onHandText(rows: readonly StockBalance[], baseUom: string): string {
  if (rows.length === 0) return '—';
  if (rows.length === 1 && rows[0]?.displayQuantity) return rows[0].displayQuantity;
  return `${fmt(sumOf(rows, (r) => r.physicalOnHand))} ${baseUom}`;
}

/** Items (product master) per stock-owning customer, with their server pack levels (BE-168/170/177). */
export function ItemsPage() {
  const can = useStockCan();
  const [customerId, setCustomerId] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<ItemMaster | 'new'>();
  const [openId, setOpenId] = useState<string>();
  const items = useItems(customerId, can.view);
  const balances = useBalances({ customerId }, can.stock);
  const customers = useNames(CUSTOMER);
  const byItem = useMemo(() => {
    const m = new Map<string, StockBalance[]>();
    for (const b of balances.data ?? []) m.set(b.productId, [...(m.get(b.productId) ?? []), b]);
    return m;
  }, [balances.data]);
  const rows = useMemo(() => {
    const t = search.trim().toLowerCase();
    return (items.data ?? []).filter(
      (p) =>
        !t ||
        `${p.customerSku} ${p.description} ${p.barcode ?? ''} ${p.brand ?? ''} ${p.secondaryCode ?? ''}`
          .toLowerCase()
          .includes(t),
    );
  }, [items.data, search]);
  const open = (items.data ?? []).find((p) => p.id === openId);
  if (!can.view)
    return (
      <div>
        <PageHeader title="Items" />
        <StatusMessage kind="denied" title="You do not have permission to view warehouse items" />
      </div>
    );
  return (
    <ListPage
      title="Items"
      description="Each customer's goods with their pack levels — pieces, cases and pallets. Stock, receipts and releases use these units."
      crumbs={[{ label: 'Warehouse', to: '/ops/warehouse' }, { label: 'Items' }]}
      newLabel="New item"
      onNew={can.manage ? () => setEditing('new') : undefined}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="SKU, description, barcode or brand…"
      filterCount={customerId ? 1 : 0}
      onClearFilters={() => setCustomerId('')}
      filters={
        <LookupPick
          label="Customer"
          spec={CUSTOMER}
          value={customerId}
          onChange={setCustomerId}
          allLabel="All customers"
        />
      }
      actions={
        <span className="flex flex-wrap gap-4">
          <Link to="/ops/warehouse/stock" className="text-body-s font-medium text-brand hover:underline">
            Stock on hand
          </Link>
          <Link to="/ops/warehouse/shelf-life" className="text-body-s font-medium text-brand hover:underline">
            Shelf-life rules
          </Link>
        </span>
      }
    >
      {items.error ? <ErrorNote error={items.error} /> : null}
      <DataTable
        caption="Items"
        exportName="Items"
        rows={rows}
        loading={items.isPending}
        rowKey={(r) => r.id}
        onRowClick={(r) => setOpenId(r.id)}
        rowLabel={(r) => `Open ${r.customerSku}`}
        emptyTitle="No items yet"
        emptyDescription="Add the customer's goods once; receipts and releases then pick them by SKU."
        columns={[
          {
            key: 'sku',
            header: 'Item',
            cell: (r) => (
              <span className="block min-w-0">
                <span className="block font-medium">{r.customerSku}</span>
                <span className="block truncate text-caption text-fg-muted">{r.description}</span>
              </span>
            ),
          },
          {
            key: 'own',
            header: 'Owner',
            hideOnMobile: true,
            cell: (r) => customers[r.stockOwnerCustomerId] ?? '—',
          },
          {
            key: 'pk',
            header: 'Pack levels',
            cell: (r) =>
              packSummary(r.packLevels) || <span className="text-fg-muted">{r.baseUomCode} only</span>,
          },
          { key: 'bc', header: 'Barcode', hideOnMobile: true, cell: (r) => d(r.barcode) },
          {
            key: 'or',
            header: 'Origin · HS',
            hideOnMobile: true,
            cell: (r) => [r.originCountryCode, r.hsCode].filter(Boolean).join(' · ') || '—',
          },
          {
            key: 'sl',
            header: 'Shelf life',
            hideOnMobile: true,
            cell: (r) => (r.shelfLifeDays ? `${fmt(r.shelfLifeDays)} days` : '—'),
          },
          ...(can.stock
            ? [
                {
                  key: 'oh',
                  header: 'On hand',
                  align: 'right' as const,
                  cell: (r: ItemMaster) => onHandText(byItem.get(r.id) ?? [], r.baseUomCode),
                },
                {
                  key: 'plt',
                  header: 'Pallets',
                  align: 'right' as const,
                  hideOnMobile: true,
                  cell: (r: ItemMaster) => {
                    const p = palletTotal(byItem.get(r.id) ?? []);
                    return p == null ? '—' : fmt(p);
                  },
                },
              ]
            : []),
          {
            key: 'st',
            header: 'Status',
            hideOnMobile: true,
            cell: (r) => (
              <Badge tone={r.isActive ? 'success' : 'neutral'}>{r.isActive ? 'Active' : 'Inactive'}</Badge>
            ),
          },
        ]}
      />
      {editing ? (
        <ItemFormDialog
          item={editing === 'new' ? undefined : editing}
          customerId={customerId}
          onClose={() => setEditing(undefined)}
          onSaved={(p) => {
            setEditing(undefined);
            setOpenId(p.id);
          }}
        />
      ) : null}
      {open && !editing ? (
        <ItemDrawer
          item={open}
          owner={customers[open.stockOwnerCustomerId]}
          canManage={can.manage}
          canStock={can.stock}
          onEdit={() => setEditing(open)}
          onClose={() => setOpenId(undefined)}
        />
      ) : null}
    </ListPage>
  );
}

const str = (v: unknown) => (v == null ? '' : String(v));

function initialForm(item: ItemMaster | undefined, customerId: string) {
  return {
    stockOwnerCustomerId: item?.stockOwnerCustomerId ?? customerId,
    customerSku: item?.customerSku ?? '',
    description: item?.description ?? '',
    barcode: str(item?.barcode),
    baseUomCode: item?.baseUomCode?.toUpperCase() ?? '',
    receiptUom: str(item?.defaultReceiptUomCode),
    releaseUom: str(item?.defaultReleaseUomCode),
    lengthCm: str(item?.lengthCm),
    widthCm: str(item?.widthCm),
    heightCm: str(item?.heightCm),
    weightKg: str(item?.weightKg),
    originCountryCode: str(item?.originCountryCode),
    hsCode: str(item?.hsCode),
    brand: str(item?.brand),
    secondaryCode: str(item?.secondaryCode),
    netContentValue: str(item?.netContentValue),
    netContentUom: str(item?.netContentUom),
    storageClass: str(item?.storageClass),
    commodity: str(item?.commodity),
    shelfLifeDays: str(item?.shelfLifeDays),
    minAtReceipt: str(item?.minRemainingShelfLifeDaysAtReceipt),
    minAtRelease: str(item?.minRemainingShelfLifeDaysAtRelease),
  };
}

/** Problems with the shelf-life days as typed (the server re-checks). */
export function shelfLifeProblem(days: string, atReceipt: string, atRelease: string): string | undefined {
  const n = (v: string) => (v.trim() === '' ? null : Number(v));
  const life = n(days);
  const rec = n(atReceipt);
  const rel = n(atRelease);
  if (life != null && !(Number.isInteger(life) && life > 0))
    return 'Shelf life must be a whole number of days above zero.';
  for (const v of [rec, rel])
    if (v != null && !(Number.isInteger(v) && v >= 0))
      return 'Minimum remaining days must be whole days, zero or more.';
  if (life != null && ((rec != null && rec > life) || (rel != null && rel > life)))
    return 'Minimum remaining days cannot be more than the shelf life.';
  return undefined;
}

/** New item (POST) or edit (PUT with the concurrency stamp); pack levels go in the same request. */
export function ItemFormDialog({
  item,
  customerId,
  onClose,
  onSaved,
}: {
  item?: ItemMaster;
  customerId: string;
  onClose: () => void;
  onSaved: (p: ItemMaster) => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const uoms = useUomOptions();
  const editing = !!item;
  const [f, setF] = useState(() => initialForm(item, customerId));
  const [pack, setPack] = useState<PackForm>(() =>
    item
      ? packFormFrom(item.packLevels, item.baseUomCode)
      : { base: blankLevel(), case: blankLevel(), pallet: blankLevel() },
  );
  const [flags, setFlags] = useState({
    trackBatch: item?.trackBatch ?? true,
    trackExpiry: item?.trackExpiry ?? true,
    trackSerial: item?.trackSerial ?? false,
  });
  const [problem, setProblem] = useState<string>();
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const setLevel = (lv: keyof PackForm, k: keyof LevelForm) => (v: string) =>
    setPack((p) => ({ ...p, [lv]: { ...p[lv], [k]: v } }));
  const base = f.baseUomCode.toUpperCase();
  const levelUnits = [base, pack.case.uomCode, pack.pallet.uomCode]
    .filter(Boolean)
    .map((u) => ({ value: u.toUpperCase(), label: u.toUpperCase() }));
  const n = (v: string) => (v.trim() === '' ? null : Number(v));
  const submit = async () => {
    setProblem(undefined);
    setError(undefined);
    if (!f.stockOwnerCustomerId || !f.customerSku.trim() || !f.description.trim() || !base)
      return setProblem('Enter the customer, SKU, description and base unit.');
    const errs = packFormProblems(base, pack);
    const shelf = shelfLifeProblem(f.shelfLifeDays, f.minAtReceipt, f.minAtRelease);
    if (shelf) errs.push(shelf);
    if (errs.length) return setProblem(errs.join(' '));
    const common = {
      description: f.description.trim(),
      defaultReceiptUomCode: f.receiptUom || null,
      defaultReleaseUomCode: f.releaseUom || null,
      barcode: f.barcode.trim() || null,
      lengthCm: n(f.lengthCm),
      widthCm: n(f.widthCm),
      heightCm: n(f.heightCm),
      weightKg: n(f.weightKg),
      productCategoryId: item?.productCategoryId ?? null,
      packagingTypeId: item?.packagingTypeId ?? null,
      handlingProfileId: item?.handlingProfileId ?? null,
      originCountryCode: f.originCountryCode || null,
      hsCode: f.hsCode.trim() || null,
      brand: f.brand.trim() || null,
      secondaryCode: f.secondaryCode.trim() || null,
      netContentValue: n(f.netContentValue),
      netContentUom: f.netContentUom || null,
      storageClass: f.storageClass.trim() || null,
      commodity: f.commodity.trim() || null,
      shelfLifeDays: n(f.shelfLifeDays),
      minRemainingShelfLifeDaysAtReceipt: n(f.minAtReceipt),
      minRemainingShelfLifeDaysAtRelease: n(f.minAtRelease),
      packLevels: packLevelsToSave(base, pack),
      ...flags,
    };
    setPending(true);
    try {
      const p = item
        ? await api.put<ItemMaster>(productPath(item.id), {
            ...common,
            concurrencyStamp: item.concurrencyStamp,
          })
        : await api.post<ItemMaster>(PRODUCTS, {
            ...common,
            stockOwnerCustomerId: f.stockOwnerCustomerId,
            customerSku: f.customerSku.trim(),
            baseUomCode: base,
          });
      await qc.invalidateQueries({ queryKey: whKey });
      toast({ title: `Item ${p.customerSku} saved` });
      onSaved(p);
    } catch (e) {
      setError(e);
    } finally {
      setPending(false);
    }
  };
  const levelRow = (lv: keyof PackForm, label: string) => (
    <fieldset className="space-y-3 rounded-lg border border-border-subtle p-3">
      <legend className="px-1 text-body-s font-semibold">{label}</legend>
      <div className="grid gap-3 sm:grid-cols-4">
        {lv === 'base' && editing ? (
          <TextField label="Base unit (smallest)" value={base} disabled hint="Fixed once the item exists." />
        ) : lv === 'base' ? (
          <PickField
            label="Base unit (smallest)"
            required
            searchable
            options={uoms}
            value={f.baseUomCode}
            onChange={set('baseUomCode')}
            hint="e.g. PCS, BTL, BAG, KG"
          />
        ) : (
          <>
            <PickField
              label={lv === 'case' ? 'Case unit' : 'Pallet unit'}
              searchable
              options={uoms}
              value={pack[lv].uomCode}
              onChange={setLevel(lv, 'uomCode')}
              hint={lv === 'case' ? 'e.g. CTN, CS, BOX — optional' : 'e.g. PLT — optional'}
            />
            <TextField
              label={
                lv === 'case'
                  ? `${base || 'Base units'} per ${pack.case.uomCode || 'case'}`
                  : `${pack.case.uomCode || base || 'Units'} per ${pack.pallet.uomCode || 'pallet'}`
              }
              inputMode="decimal"
              value={pack[lv].perParent}
              disabled={!pack[lv].uomCode}
              onChange={(e) => setLevel(lv, 'perParent')(e.target.value)}
            />
          </>
        )}
        <TextField
          label={`${label} barcode`}
          value={pack[lv].barcode}
          onChange={(e) => setLevel(lv, 'barcode')(e.target.value)}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-6">
        {(
          [
            ['netWeightKg', 'Net kg'],
            ['grossWeightKg', 'Gross kg'],
            ['lengthCm', 'Length cm'],
            ['widthCm', 'Width cm'],
            ['heightCm', 'Height cm'],
            ['cbm', 'CBM'],
          ] as const
        ).map(([k, l]) => (
          <TextField
            key={k}
            label={`${label} ${l.toLowerCase()}`}
            inputMode="decimal"
            value={pack[lv][k]}
            onChange={(e) => setLevel(lv, k)(e.target.value)}
          />
        ))}
      </div>
    </fieldset>
  );
  return (
    <Dialog
      open
      onClose={onClose}
      size="xl"
      dirty
      title={editing ? `Edit ${item.customerSku}` : 'New item'}
      description={
        editing
          ? 'Changes apply to new receipts and releases. Stock already received keeps the units it was booked in.'
          : 'Goods belong to the customer who owns them. An SKU that already exists for this customer is reused.'
      }
    >
      <form
        noValidate
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <section className="grid gap-4 sm:grid-cols-2">
          {editing ? null : (
            <div className="sm:col-span-2">
              <LookupPick
                label="Customer (stock owner)"
                spec={CUSTOMER}
                required
                value={f.stockOwnerCustomerId}
                onChange={set('stockOwnerCustomerId')}
              />
            </div>
          )}
          <TextField
            label="SKU"
            required
            disabled={editing}
            value={f.customerSku}
            onChange={(e) => set('customerSku')(e.target.value)}
          />
          <TextField label="Barcode" value={f.barcode} onChange={(e) => set('barcode')(e.target.value)} />
          <div className="sm:col-span-2">
            <TextField
              label="Description"
              required
              value={f.description}
              onChange={(e) => set('description')(e.target.value)}
            />
          </div>
          <TextField label="Brand" value={f.brand} onChange={(e) => set('brand')(e.target.value)} />
          <TextField
            label="Secondary code"
            hint="e.g. the supplier's own item code"
            value={f.secondaryCode}
            onChange={(e) => set('secondaryCode')(e.target.value)}
          />
        </section>

        <section className="space-y-3">
          <h3 className="text-body font-semibold">Pack levels</h3>
          <p className="text-body-s text-fg-muted">
            Up to three levels. The server keeps stock in the base unit and shows it as pallets + cases +
            pieces. Weights and sizes per level are used for receipt and release weights and CBM.
          </p>
          {levelRow('base', 'Base unit')}
          {levelRow('case', 'Case')}
          {levelRow('pallet', 'Pallet')}
          {packSummary(packLevelsToSave(base, pack)) ? (
            <p
              role="status"
              className="rounded-lg border border-border-subtle bg-surface-muted px-3 py-2 text-body-s"
            >
              {packSummary(packLevelsToSave(base, pack))}
            </p>
          ) : null}
          {levelUnits.length > 1 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <PickField
                label="Receive in"
                options={levelUnits}
                value={f.receiptUom}
                onChange={set('receiptUom')}
              />
              <PickField
                label="Release in"
                options={levelUnits}
                value={f.releaseUom}
                onChange={set('releaseUom')}
              />
            </div>
          ) : null}
        </section>

        <section className="space-y-3">
          <h3 className="text-body font-semibold">Origin, content and storage</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <LookupPick
              label="Country of origin"
              spec={COUNTRY}
              value={f.originCountryCode}
              onChange={set('originCountryCode')}
              hint="Default for new lots; a receipt can record another origin per lot."
            />
            <TextField label="HS code" value={f.hsCode} onChange={(e) => set('hsCode')(e.target.value)} />
            <TextField
              label="Net content"
              inputMode="decimal"
              value={f.netContentValue}
              onChange={(e) => set('netContentValue')(e.target.value)}
              hint="e.g. 500 for a 500 ML bottle"
            />
            <PickField
              label="Net content unit"
              searchable
              options={uoms}
              value={f.netContentUom}
              onChange={set('netContentUom')}
            />
            <TextField
              label="Storage class"
              hint="e.g. Ambient, Chilled, Frozen"
              value={f.storageClass}
              onChange={(e) => set('storageClass')(e.target.value)}
            />
            <TextField
              label="Commodity"
              value={f.commodity}
              onChange={(e) => set('commodity')(e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            <TextField
              label="Length (cm)"
              inputMode="decimal"
              value={f.lengthCm}
              onChange={(e) => set('lengthCm')(e.target.value)}
            />
            <TextField
              label="Width (cm)"
              inputMode="decimal"
              value={f.widthCm}
              onChange={(e) => set('widthCm')(e.target.value)}
            />
            <TextField
              label="Height (cm)"
              inputMode="decimal"
              value={f.heightCm}
              onChange={(e) => set('heightCm')(e.target.value)}
            />
            <TextField
              label="Weight (kg)"
              inputMode="decimal"
              value={f.weightKg}
              onChange={(e) => set('weightKg')(e.target.value)}
            />
          </div>
          <p className="text-caption text-fg-muted">Size and weight here are per base unit.</p>
        </section>

        <section className="space-y-3">
          <h3 className="text-body font-semibold">Shelf life</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="Shelf life (days)"
              inputMode="numeric"
              value={f.shelfLifeDays}
              onChange={(e) => set('shelfLifeDays')(e.target.value)}
            />
            <TextField
              label="Minimum days left at receipt"
              inputMode="numeric"
              value={f.minAtReceipt}
              onChange={(e) => set('minAtReceipt')(e.target.value)}
            />
            <TextField
              label="Minimum days left at release"
              inputMode="numeric"
              value={f.minAtRelease}
              onChange={(e) => set('minAtRelease')(e.target.value)}
            />
          </div>
          <p className="text-caption text-fg-muted">
            The server refuses receipts and releases with less shelf life left. Approved customer rules on the
            Shelf-life rules page also apply.
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-body font-semibold">Tracking</h3>
          {CheckRow('Batch / lot', flags.trackBatch, (b) => setFlags((x) => ({ ...x, trackBatch: b })))}
          {CheckRow('Expiry date', flags.trackExpiry, (b) => setFlags((x) => ({ ...x, trackExpiry: b })))}
          {CheckRow(
            'Serial numbers',
            flags.trackSerial,
            (b) => setFlags((x) => ({ ...x, trackSerial: b })),
            'Equipment and machines',
          )}
        </section>

        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {error ? <ErrorNote error={error} /> : null}
        <div data-form-footer className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving…' : editing ? 'Save changes' : 'Save item'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function ItemDrawer({
  item,
  owner,
  canManage,
  canStock,
  onEdit,
  onClose,
}: {
  item: ItemMaster;
  owner: string | undefined;
  canManage: boolean;
  canStock: boolean;
  onEdit: () => void;
  onClose: () => void;
}) {
  const { principal } = useSession();
  const write = useWhWrite();
  const [action, setAction] = useState<ActionSpec>();
  const lots = useLots(
    { productId: item.id, customerId: item.stockOwnerCustomerId, pageSize: 200 },
    canStock,
  );
  const lotRows = lots.data?.items ?? [];
  const levels = [...(item.packLevels ?? [])]
    .filter((l) => l.isActive !== false)
    .sort((a, b) => Number(a.level) - Number(b.level));
  const canDeactivate =
    canManage && item.isActive && hasPermission(principal, WH_PERM('manage')) && !!item.concurrencyStamp;
  return (
    <Dialog open onClose={onClose} size="lg" title={`${item.customerSku} — ${item.description}`}>
      <div className="space-y-6">
        {canManage ? (
          <div className="flex flex-wrap gap-2">
            {item.isActive ? (
              <Button variant="secondary" onClick={onEdit}>
                Edit item
              </Button>
            ) : null}
            {canDeactivate ? (
              <Button
                variant="ghost"
                onClick={() =>
                  setAction({
                    title: `Deactivate ${item.customerSku}`,
                    description:
                      'A deactivated item cannot be picked on new documents. Stock already in the warehouse is not changed.',
                    schema: 'DeactivateProductRequest',
                    include: ['reason'],
                    extra: { concurrencyStamp: item.concurrencyStamp },
                    path: productPath(item.id, '/deactivate'),
                    submitLabel: 'Deactivate item',
                    done: `${item.customerSku} deactivated`,
                    tone: 'danger',
                    cancelLabel: 'Keep item',
                    onDone: onClose,
                  })
                }
              >
                Deactivate
              </Button>
            ) : null}
          </div>
        ) : null}
        <DescriptionList
          items={[
            { label: 'Owner', value: owner ?? '—' },
            { label: 'Internal code', value: d(item.internalProductCode) },
            { label: 'Barcode', value: d(item.barcode) },
            { label: 'Brand', value: d(item.brand) },
            { label: 'Secondary code', value: d(item.secondaryCode) },
            { label: 'Base unit', value: item.baseUomCode.toUpperCase() },
            {
              label: 'Receive in · release in',
              value: `${d(item.defaultReceiptUomCode)} · ${d(item.defaultReleaseUomCode)}`,
            },
            { label: 'Size · weight (per base unit)', value: `${size(item)} · ${kg(item.weightKg)}` },
            {
              label: 'Net content',
              value: item.netContentValue ? `${fmt(item.netContentValue)} ${d(item.netContentUom)}` : '—',
            },
            { label: 'Storage class · commodity', value: `${d(item.storageClass)} · ${d(item.commodity)}` },
            {
              label: 'Country of origin · HS code',
              value: `${d(item.originCountryCode)} · ${d(item.hsCode)}`,
            },
            {
              label: 'Shelf life',
              value: item.shelfLifeDays
                ? `${fmt(item.shelfLifeDays)} days (min ${d(item.minRemainingShelfLifeDaysAtReceipt)} at receipt, ${d(item.minRemainingShelfLifeDaysAtRelease)} at release)`
                : '—',
            },
            { label: 'Tracks', value: tracks(item) },
            { label: 'Status', value: item.isActive ? 'Active' : 'Inactive' },
          ]}
        />
        <section className="space-y-3">
          <h3 className="text-body font-semibold">Pack levels</h3>
          <DataTable
            caption="Pack levels"
            rows={levels}
            rowKey={(r) => String(r.level)}
            emptyTitle={`${item.baseUomCode.toUpperCase()} only`}
            emptyDescription="No case or pallet level is set for this item."
            columns={[
              { key: 'u', header: 'Unit', cell: (r) => <span className="font-medium">{r.uomCode}</span> },
              { key: 't', header: 'Level', cell: (r) => r.levelType },
              {
                key: 'q',
                header: `${item.baseUomCode.toUpperCase()} in one`,
                align: 'right',
                cell: (r) => fmt(r.conversionFactorToBase ?? (Number(r.level) === 1 ? 1 : null)),
              },
              { key: 'b', header: 'Barcode', hideOnMobile: true, cell: (r) => d(r.barcode) },
              {
                key: 'w',
                header: 'Net · gross',
                hideOnMobile: true,
                cell: (r) => `${kg(r.netWeightKg)} · ${kg(r.grossWeightKg)}`,
              },
              { key: 's', header: 'Size', hideOnMobile: true, cell: (r) => size(r) },
              { key: 'c', header: 'CBM', align: 'right', hideOnMobile: true, cell: (r) => fmt(r.cbm) },
            ]}
          />
          {packSummary(item.packLevels) ? (
            <p className="text-body-s text-fg-muted">{packSummary(item.packLevels)}</p>
          ) : null}
        </section>
        {canStock ? (
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-body font-semibold">Stock by lot</h3>
              <Link to="/ops/warehouse/lots" className="text-body-s font-medium text-brand hover:underline">
                All lots
              </Link>
            </div>
            {lots.error ? <ErrorNote error={lots.error} /> : null}
            <DataTable
              caption={`Stock of ${item.customerSku}`}
              rows={lotRows}
              loading={lots.isPending}
              rowKey={(r) => r.stockIdentityId}
              emptyTitle="No stock of this item"
              columns={[
                { key: 'b', header: 'Batch', cell: (r) => d(r.batchLot) },
                { key: 'p', header: 'Produced', hideOnMobile: true, cell: (r) => d(r.productionDate) },
                { key: 'e', header: 'Expiry', cell: (r) => d(r.expiryDate) },
                { key: 'c', header: 'Condition', hideOnMobile: true, cell: (r) => r.conditionCode },
                { key: 'q', header: 'On hand', align: 'right', cell: (r) => d(r.displayQuantity) },
              ]}
            />
          </section>
        ) : null}
      </div>
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </Dialog>
  );
}
