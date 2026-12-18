import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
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
import { d } from '@/features/ops-shared/ops-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { CheckRow, useUomOptions } from './WhForms';
import {
  conversionsToSave,
  formatSplit,
  packLevels,
  packProblems,
  packSummary,
  type PackLevel,
  type UomConversion,
} from './packs';
import { CONVERSIONS, useStockData, type ItemMaster } from './stock-data';
import { CUSTOMER, WH, WH_PERM, qty, whKey, type AvailableStock } from './wh-api';

const COUNTRY: LookupSpec = { resource: 'countries', value: 'isoAlpha2' };

const tracks = (p: ItemMaster) =>
  [p.trackBatch ? 'Batch' : '', p.trackExpiry ? 'Expiry' : '', p.trackSerial ? 'Serial' : '']
    .filter(Boolean)
    .join(', ') || '—';

const size = (p: ItemMaster) =>
  [
    p.lengthCm && p.widthCm && p.heightCm ? `${p.lengthCm}×${p.widthCm}×${p.heightCm} cm` : '',
    p.weightKg ? `${qty(p.weightKg)} kg` : '',
  ]
    .filter(Boolean)
    .join(' · ') || '—';

/** Items (product master) per stock-owning customer, with their pack levels (OP010, M085). */
export function ItemsPage() {
  const { principal } = useSession();
  const [customerId, setCustomerId] = useState('');
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<ItemMaster>();
  const data = useStockData(customerId);
  const customers = useNames(CUSTOMER);
  const canManage = hasPermission(principal, WH_PERM('manage'));
  const onHand = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of data.stock.data ?? [])
      m.set(s.productId, (m.get(s.productId) ?? 0) + Number(s.physicalOnHand));
    return m;
  }, [data.stock.data]);
  const rows = useMemo(() => {
    const t = search.trim().toLowerCase();
    return (data.items.data ?? []).filter(
      (p) => !t || `${p.customerSku} ${p.description} ${p.barcode ?? ''}`.toLowerCase().includes(t),
    );
  }, [data.items.data, search]);
  if (!hasPermission(principal, WH_PERM('view')))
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
      onNew={canManage ? () => setCreating(true) : undefined}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="SKU, description or barcode…"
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
        <Link to="/ops/warehouse/stock" className="text-body-s font-medium text-brand hover:underline">
          Stock on hand
        </Link>
      }
    >
      {data.items.error ? <ErrorNote error={data.items.error} /> : null}
      {!data.canConv ? (
        <p className="mx-5 mt-3 text-body-s text-fg-muted">
          Pack levels are hidden: viewing unit conversions needs the reference-data view permission.
        </p>
      ) : null}
      <DataTable
        caption="Items"
        exportName="Items"
        rows={rows}
        loading={data.items.isPending}
        rowKey={(r) => r.id}
        onRowClick={setOpen}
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
              packSummary(data.levelsOf(r.id, r.baseUomCode)) || (
                <span className="text-fg-muted">{r.baseUomCode} only</span>
              ),
          },
          { key: 'bc', header: 'Barcode', hideOnMobile: true, cell: (r) => d(r.barcode) },
          {
            key: 'or',
            header: 'Origin · HS',
            hideOnMobile: true,
            cell: (r) => [r.originCountryCode, r.hsCode].filter(Boolean).join(' · ') || '—',
          },
          { key: 'tr', header: 'Tracks', hideOnMobile: true, cell: tracks },
          ...(data.canStock
            ? [
                {
                  key: 'oh',
                  header: 'On hand',
                  align: 'right' as const,
                  cell: (r: ItemMaster) =>
                    onHand.has(r.id)
                      ? formatSplit(onHand.get(r.id)!, data.levelsOf(r.id, r.baseUomCode))
                      : '—',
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
      {creating ? (
        <NewItemDrawer
          customerId={customerId}
          conversions={data.conversions.data}
          onClose={() => setCreating(false)}
          onSaved={(p) => {
            setCreating(false);
            setOpen(p);
          }}
        />
      ) : null}
      {open ? (
        <ItemDrawer
          item={open}
          owner={customers[open.stockOwnerCustomerId]}
          levels={data.levelsOf(open.id, open.baseUomCode)}
          stock={(data.stock.data ?? []).filter((s) => s.productId === open.id)}
          canStock={data.canStock}
          onClose={() => setOpen(undefined)}
        />
      ) : null}
    </ListPage>
  );
}

/** Save the pack levels as direct conversions to the base unit (skip ones that already exist). */
async function saveLevels(
  productId: string,
  baseUom: string,
  list: { fromUomCode: string; toUomCode: string; factor: number }[],
  existing: readonly UomConversion[] | undefined,
) {
  const have = packLevels(productId, baseUom, existing);
  for (const c of list) {
    if (have.some((l) => l.uom === c.fromUomCode && l.perBase === c.factor)) continue;
    await api.post(CONVERSIONS, { productId, ...c, precision: 4 });
  }
}

function NewItemDrawer({
  customerId,
  conversions,
  onClose,
  onSaved,
}: {
  customerId: string;
  conversions: UomConversion[] | undefined;
  onClose: () => void;
  onSaved: (p: ItemMaster) => void;
}) {
  const { principal } = useSession();
  const canConvManage = hasPermission(principal, 'master.reference.manage');
  const qc = useQueryClient();
  const toast = useToast();
  const uoms = useUomOptions();
  const [f, setF] = useState({
    stockOwnerCustomerId: customerId,
    customerSku: '',
    description: '',
    barcode: '',
    baseUomCode: '',
    caseUom: '',
    perCase: '',
    palletUom: '',
    perPallet: '',
    receiptUom: '',
    releaseUom: '',
    lengthCm: '',
    widthCm: '',
    heightCm: '',
    weightKg: '',
    originCountryCode: '',
    hsCode: '',
  });
  const [flags, setFlags] = useState({ trackBatch: true, trackExpiry: true, trackSerial: false });
  const [problem, setProblem] = useState<string>();
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const pack = {
    caseUom: f.caseUom || undefined,
    perCase: f.perCase ? Number(f.perCase) : undefined,
    palletUom: f.palletUom || undefined,
    perPallet: f.perPallet ? Number(f.perPallet) : undefined,
  };
  const toSave = f.baseUomCode ? conversionsToSave(f.baseUomCode, pack) : [];
  const preview: PackLevel[] = f.baseUomCode
    ? [
        ...toSave
          .map((c) => ({ uom: c.fromUomCode, perBase: c.factor }))
          .sort((a, b) => b.perBase - a.perBase),
        { uom: f.baseUomCode.toUpperCase(), perBase: 1 },
      ]
    : [];
  const levelUnits = preview.map((l) => ({ value: l.uom, label: l.uom }));
  const n = (v: string) => (v.trim() === '' ? null : Number(v));
  const submit = async () => {
    setProblem(undefined);
    setError(undefined);
    if (!f.stockOwnerCustomerId || !f.customerSku.trim() || !f.description.trim() || !f.baseUomCode)
      return setProblem('Enter the customer, SKU, description and base unit.');
    const errs = packProblems(f.baseUomCode, pack);
    if (errs.length) return setProblem(errs.join(' '));
    if (toSave.length && !canConvManage)
      return setProblem(
        'Saving pack levels needs the reference-data manage permission. Clear the case and pallet units or ask an administrator.',
      );
    setPending(true);
    try {
      const p = await api.post<ItemMaster>(`${WH}/masters/products`, {
        stockOwnerCustomerId: f.stockOwnerCustomerId,
        customerSku: f.customerSku.trim(),
        description: f.description.trim(),
        baseUomCode: f.baseUomCode,
        defaultReceiptUomCode: f.receiptUom || null,
        defaultReleaseUomCode: f.releaseUom || null,
        barcode: f.barcode.trim() || null,
        lengthCm: n(f.lengthCm),
        widthCm: n(f.widthCm),
        heightCm: n(f.heightCm),
        weightKg: n(f.weightKg),
        originCountryCode: f.originCountryCode || null,
        hsCode: f.hsCode.trim() || null,
        ...flags,
      });
      await saveLevels(p.id, p.baseUomCode, toSave, conversions);
      await qc.invalidateQueries({ queryKey: whKey });
      toast({ title: `Item ${p.customerSku} saved` });
      onSaved(p);
    } catch (e) {
      setError(e);
      await qc.invalidateQueries({ queryKey: whKey });
    } finally {
      setPending(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      dirty={!!(f.customerSku || f.description)}
      title="New item"
      description="Goods belong to the customer who owns them. An SKU that already exists for this customer is reused."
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
          <div className="sm:col-span-2">
            <LookupPick
              label="Customer (stock owner)"
              spec={CUSTOMER}
              required
              value={f.stockOwnerCustomerId}
              onChange={set('stockOwnerCustomerId')}
            />
          </div>
          <TextField
            label="SKU"
            required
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
        </section>

        <section className="space-y-3">
          <h3 className="text-body font-semibold">Pack levels</h3>
          <p className="text-body-s text-fg-muted">
            Up to three levels. Stock is kept in the base unit and shown as pallets + cases + pieces.
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <PickField
              label="Base unit (smallest)"
              required
              searchable
              options={uoms}
              value={f.baseUomCode}
              onChange={set('baseUomCode')}
              hint="e.g. PCS, BTL, BAG, KG"
            />
            <PickField
              label="Case unit"
              searchable
              options={uoms}
              value={f.caseUom}
              onChange={set('caseUom')}
              hint="e.g. CTN, CS, BOX — optional"
            />
            <TextField
              label={`${f.baseUomCode || 'Base units'} per ${f.caseUom || 'case'}`}
              inputMode="numeric"
              value={f.perCase}
              disabled={!f.caseUom}
              onChange={(e) => set('perCase')(e.target.value)}
            />
            <div className="hidden sm:block" />
            <PickField
              label="Pallet unit"
              searchable
              options={uoms}
              value={f.palletUom}
              onChange={set('palletUom')}
              hint="e.g. PLT — optional"
            />
            <TextField
              label={`${f.caseUom || f.baseUomCode || 'Units'} per ${f.palletUom || 'pallet'}`}
              inputMode="numeric"
              value={f.perPallet}
              disabled={!f.palletUom}
              onChange={(e) => set('perPallet')(e.target.value)}
            />
          </div>
          {preview.length > 1 ? (
            <p
              role="status"
              className="rounded-lg border border-border-subtle bg-surface-muted px-3 py-2 text-body-s"
            >
              {packSummary(preview)}
              {preview.length > 2
                ? ` · 1 ${preview[0]?.uom} = ${qty(preview[0]?.perBase)} ${preview[preview.length - 1]?.uom}`
                : ''}
            </p>
          ) : null}
          {preview.length > 1 ? (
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
          <h3 className="text-body font-semibold">Size, weight and origin</h3>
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
          <div className="grid gap-4 sm:grid-cols-2">
            <LookupPick
              label="Country of origin"
              spec={COUNTRY}
              value={f.originCountryCode}
              onChange={set('originCountryCode')}
            />
            <TextField label="HS code" value={f.hsCode} onChange={(e) => set('hsCode')(e.target.value)} />
          </div>
          <p className="text-caption text-fg-muted">
            Size and weight are per base unit. Origin per batch and production date are not stored by the
            server yet (backend BE-171, BE-172).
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
            {pending ? 'Saving…' : 'Save item'}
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
  levels,
  stock,
  canStock,
  onClose,
}: {
  item: ItemMaster;
  owner: string | undefined;
  levels: PackLevel[];
  stock: AvailableStock[];
  canStock: boolean;
  onClose: () => void;
}) {
  const { principal } = useSession();
  const canConvManage = hasPermission(principal, 'master.reference.manage');
  const qc = useQueryClient();
  const toast = useToast();
  const uoms = useUomOptions();
  const [add, setAdd] = useState({ uom: '', per: '' });
  const [problem, setProblem] = useState<string>();
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const base = item.baseUomCode.toUpperCase();
  const total = stock.reduce((s, x) => s + Number(x.physicalOnHand), 0);
  const free = stock.reduce((s, x) => s + Number(x.availableQuantity), 0);
  const addLevel = async () => {
    setProblem(undefined);
    setError(undefined);
    const uom = add.uom.toUpperCase();
    const per = Number(add.per);
    if (!uom || uom === base) return setProblem('Choose a unit other than the base unit.');
    if (levels.some((l) => l.uom === uom)) return setProblem(`${uom} is already a level of this item.`);
    if (!Number.isInteger(per) || per < 2)
      return setProblem(`Enter how many ${base} one ${uom} holds (2 or more).`);
    setPending(true);
    try {
      await api.post(CONVERSIONS, {
        productId: item.id,
        fromUomCode: uom,
        toUomCode: base,
        factor: per,
        precision: 4,
      });
      await qc.invalidateQueries({ queryKey: whKey });
      toast({ title: `${uom} added` });
      setAdd({ uom: '', per: '' });
    } catch (e) {
      setError(e);
    } finally {
      setPending(false);
    }
  };
  return (
    <Dialog open onClose={onClose} size="lg" title={`${item.customerSku} — ${item.description}`}>
      <div className="space-y-6">
        <DescriptionList
          items={[
            { label: 'Owner', value: owner ?? '—' },
            { label: 'Internal code', value: d(item.internalProductCode) },
            { label: 'Barcode', value: d(item.barcode) },
            { label: 'Base unit', value: base },
            {
              label: 'Receive in · release in',
              value: `${d(item.defaultReceiptUomCode)} · ${d(item.defaultReleaseUomCode)}`,
            },
            { label: 'Size · weight (per base unit)', value: size(item) },
            { label: 'Country of origin', value: d(item.originCountryCode) },
            { label: 'HS code', value: d(item.hsCode) },
            { label: 'Tracks', value: tracks(item) },
            { label: 'Status', value: item.isActive ? 'Active' : 'Inactive' },
          ]}
        />
        <section className="space-y-3">
          <h3 className="text-body font-semibold">Pack levels</h3>
          <table className="w-full text-body-s">
            <caption className="sr-only">Pack levels</caption>
            <thead>
              <tr className="text-left text-caption text-fg-muted">
                <th className="py-1 font-medium">Unit</th>
                <th className="py-1 text-right font-medium">{base} in one</th>
              </tr>
            </thead>
            <tbody>
              {levels.map((l) => (
                <tr key={l.uom} className="border-t border-border-subtle">
                  <td className="py-1.5 font-medium">{l.uom}</td>
                  <td className="py-1.5 text-right">{qty(l.perBase)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {levels.length > 1 ? <p className="text-body-s text-fg-muted">{packSummary(levels)}</p> : null}
          {canConvManage && levels.length < 3 ? (
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-40">
                <PickField
                  label="Add unit"
                  searchable
                  options={uoms}
                  value={add.uom}
                  onChange={(v) => setAdd((x) => ({ ...x, uom: v }))}
                />
              </div>
              <div className="w-40">
                <TextField
                  label={`${base} in one`}
                  inputMode="numeric"
                  value={add.per}
                  onChange={(e) => setAdd((x) => ({ ...x, per: e.target.value }))}
                />
              </div>
              <Button type="button" variant="secondary" disabled={pending} onClick={() => void addLevel()}>
                {pending ? 'Adding…' : 'Add level'}
              </Button>
            </div>
          ) : null}
          {problem ? (
            <p role="alert" className="text-body-s text-danger">
              {problem}
            </p>
          ) : null}
          {error ? <ErrorNote error={error} /> : null}
        </section>
        {canStock ? (
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-body font-semibold">Stock</h3>
              <span className="text-body-s text-fg-muted">
                On hand {formatSplit(total, levels)} · free {formatSplit(free, levels)}
              </span>
            </div>
            <DataTable
              caption={`Stock of ${item.customerSku}`}
              rows={stock}
              rowKey={(r) => r.stockIdentityId}
              emptyTitle="No stock of this item"
              columns={[
                { key: 'b', header: 'Batch', cell: (r) => d(r.batchLot) },
                { key: 'e', header: 'Expiry', cell: (r) => d(r.expiryDate?.slice(0, 10)) },
                { key: 'c', header: 'Condition', cell: (r) => r.conditionCode },
                {
                  key: 'q',
                  header: 'On hand',
                  align: 'right',
                  cell: (r) => formatSplit(Number(r.physicalOnHand), levels),
                },
              ]}
            />
          </section>
        ) : null}
      </div>
    </Dialog>
  );
}
