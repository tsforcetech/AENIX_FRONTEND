import type { Request } from '@playwright/test';
import type { MockState } from '../mock-api';

/**
 * Test harness only (DELTA-1221 warehouse products and stock): simulates the WarehouseEndpoints.cs
 * routes for product PUT/deactivate with packLevels (BE-168/170/177), /stock/balances (BE-169),
 * /stock/lots (BE-173/175), /stock/ageing (BE-184), /pallets (BE-174) and shelf-life settings (BE-175).
 * Permission codes follow the endpoint source. Tables live in `state.masters` under `wh-*` keys:
 * `wh-products` (shared with mock-api), `wh-balances`, `wh-lots`, `wh-ageing`, `wh-pallets`, `wh-shelf`.
 * Never used by the app.
 */
type Rec = Record<string, unknown>;
export type MockResponse = { status: number; body: unknown };

/** "Today" for expiry filters (specs fix the browser clock to the same day). */
export const WH_STOCK_TODAY = '2026-12-18';

const ok = (body: unknown, status = 200): MockResponse => ({ status, body });
const forbidden: MockResponse = { status: 403, body: { title: 'Forbidden', status: 403 } };
const notFound: MockResponse = { status: 404, body: { title: 'NotFound', status: 404 } };
const conflict: MockResponse = {
  status: 409,
  body: {
    title: 'Conflict',
    status: 409,
    detail: 'The item was changed by someone else. Reload and try again.',
  },
};
const bad = (detail: string): MockResponse => ({
  status: 400,
  body: { title: 'Validation', status: 400, detail },
});

function savePackLevels(productId: string, inputs: Rec[] | undefined): Rec[] {
  const caseQty = Number(inputs?.find((l) => Number(l.level) === 2)?.quantityPerParentLevel ?? 1);
  return (inputs ?? [])
    .map((l): Rec => ({
      ...l,
      id: `${productId}-pl${String(l.level)}`,
      productId,
      uomCode: String(l.uomCode).toUpperCase(),
      conversionFactorToBase:
        Number(l.level) === 1
          ? 1
          : Number(l.level) === 2
            ? Number(l.quantityPerParentLevel)
            : Number(l.quantityPerParentLevel) * caseQty,
      isActive: true,
    }))
    .sort((a, b) => Number(a.level) - Number(b.level));
}

function packLevelError(base: string, inputs: Rec[] | undefined): string | undefined {
  if (!inputs?.length) return undefined;
  if (inputs.length > 3) return 'A product supports at most 3 packaging levels (Base, Case, Pallet).';
  const b = inputs.find((l) => Number(l.level) === 1);
  if (!b || String(b.uomCode).toUpperCase() !== base.toUpperCase())
    return `Base packaging level (level 1) UomCode must match product BaseUomCode '${base}'.`;
  for (const l of inputs)
    if (l.grossWeightKg != null && l.netWeightKg != null && Number(l.grossWeightKg) < Number(l.netWeightKg))
      return `GrossWeightKg cannot be less than NetWeightKg (level ${String(l.level)}).`;
  return undefined;
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export function handleWhStock(
  state: MockState,
  req: Request,
  url: URL,
  method: string,
  permissions: string[],
): MockResponse | undefined {
  const m = url.pathname.match(/^\/api\/v1\/operations\/warehouse(\/.*)$/);
  if (!m) return undefined;
  const sub = m[1]!;
  if (method === 'GET') state.listQueries.push(`warehouse${sub}${url.search}`);
  const W = (p: string) => permissions.includes(`operations.warehouse.${p}`);
  const q = (k: string) => url.searchParams.get(k);
  const t = (k: string) => (state.masters[k] ??= []);
  const body = (): Rec => {
    const b = (req.postDataJSON() ?? {}) as Rec;
    state.posts.push({
      url: `${url.pathname}${url.search}`,
      body: b,
      csrf: req.headers()['x-xsrf-token'] ?? null,
    });
    return b;
  };
  const scoped = (r: Rec) =>
    (!q('customerId') || r.customerId === q('customerId') || r.stockOwnerCustomerId === q('customerId')) &&
    (!q('warehouseId') || r.warehouseId === q('warehouseId')) &&
    (!q('productId') || r.productId === q('productId'));

  // BE-168/170/177: product create with packLevels, get/update/deactivate with the stamp.
  if (sub === '/masters/products' && method === 'POST') {
    if (!W('manage')) return forbidden;
    const b = body();
    const products = t('wh-products');
    const existing = products.find(
      (p) => p.stockOwnerCustomerId === b.stockOwnerCustomerId && p.customerSku === b.customerSku,
    );
    if (existing) return ok(existing);
    const err = packLevelError(String(b.baseUomCode), b.packLevels as Rec[]);
    if (err) return bad(err);
    const id = `prod-${products.length + 1}`;
    const created = {
      ...b,
      id,
      isActive: true,
      concurrencyStamp: `${id}-s1`,
      packLevels: savePackLevels(id, b.packLevels as Rec[]),
    };
    products.push(created);
    return ok(created);
  }
  const pm = sub.match(/^\/masters\/products\/([^/]+)(\/deactivate)?$/);
  if (pm) {
    const p = t('wh-products').find((x) => x.id === pm[1]);
    if (method === 'GET') return W('view') ? (p ? ok(p) : notFound) : forbidden;
    if (!W('manage')) return forbidden;
    if (!p) return notFound;
    const b = body();
    if (b.concurrencyStamp !== p.concurrencyStamp) return conflict;
    if (pm[2]) {
      p.isActive = false;
    } else {
      const err = packLevelError(String(p.baseUomCode), b.packLevels as Rec[]);
      if (err) return bad(err);
      const rest = { ...b };
      const packLevels = rest.packLevels;
      delete rest.concurrencyStamp;
      delete rest.packLevels;
      Object.assign(p, rest);
      if (packLevels) p.packLevels = savePackLevels(String(p.id), packLevels as Rec[]);
    }
    p.concurrencyStamp = `${String(p.concurrencyStamp)}+`;
    return ok(p);
  }

  // BE-169: balances with server quantities.
  if (sub === '/stock/balances' && method === 'GET') {
    if (!W('stock_inquiry')) return forbidden;
    return ok(
      t('wh-balances').filter(
        (r) => scoped(r) && (!q('conditionCode') || r.conditionCode === q('conditionCode')),
      ),
    );
  }
  // BE-173/175: lots, paged, with the near-expiry filter.
  if (sub === '/stock/lots' && method === 'GET') {
    if (!W('stock_inquiry')) return forbidden;
    const within = q('expiringWithinDays');
    const limit = within ? addDays(WH_STOCK_TODAY, Number(within)) : null;
    const rows = t('wh-lots').filter(
      (r) =>
        scoped(r) &&
        (!q('conditionCode') || r.conditionCode === q('conditionCode')) &&
        (!q('batchLot') || String(r.batchLot ?? '').includes(q('batchLot')!)) &&
        (!q('palletReference') || r.palletReference === q('palletReference')) &&
        (!limit || (!!r.expiryDate && String(r.expiryDate) <= limit)),
    );
    const page = Number(q('page') ?? 1);
    const size = Number(q('pageSize') ?? 50);
    return ok({
      items: rows.slice((page - 1) * size, page * size),
      totalCount: rows.length,
      page,
      pageSize: size,
    });
  }
  // BE-184: ageing.
  if (sub === '/stock/ageing' && method === 'GET') {
    if (!W('stock_inquiry')) return forbidden;
    return ok(t('wh-ageing').filter(scoped));
  }
  // BE-174: pallets.
  if (sub === '/pallets') {
    if (method === 'GET') {
      if (!W('stock_inquiry')) return forbidden;
      const s = (q('search') ?? '').toUpperCase();
      return ok(
        t('wh-pallets').filter(
          (r) =>
            scoped(r) &&
            (!q('status') || r.status === q('status')) &&
            (!s || String(r.palletCode).includes(s)),
        ),
      );
    }
    if (!W('inbound_receive')) return forbidden;
    const b = body();
    const pallets = t('wh-pallets');
    const code = String(b.palletCode ?? '')
      .trim()
      .toUpperCase();
    if (pallets.some((p) => p.palletCode === code)) return bad(`Pallet ${code} already exists.`);
    const created = {
      ...b,
      palletCode: code,
      id: `pal-${pallets.length + 1}`,
      status: 'Available',
      palletType: b.palletType || 'Standard',
      concurrencyStamp: 'pal-s1',
      createdAtUtc: '2026-12-18T08:00:00Z',
    };
    pallets.push(created);
    return ok(created);
  }
  // BE-175: shelf-life rules.
  if (sub === '/masters/shelf-life-settings') {
    if (method === 'GET') {
      if (!W('stock_inquiry')) return forbidden;
      return ok(t('wh-shelf').filter(scoped));
    }
    if (!W('master_manage')) return forbidden;
    const b = body();
    if (b.approveImmediately && !W('master_approve')) return forbidden;
    const rules = t('wh-shelf');
    const existing = rules.find(
      (r) => r.customerId === b.customerId && (r.productId ?? null) === (b.productId ?? null),
    );
    if (existing && b.concurrencyStamp !== existing.concurrencyStamp) return conflict;
    const rule = {
      ...(existing ?? { id: `slr-${rules.length + 1}` }),
      customerId: b.customerId,
      productId: b.productId ?? null,
      minRemainingShelfLifeDaysAtReceipt: b.minRemainingShelfLifeDaysAtReceipt,
      minRemainingShelfLifeDaysAtRelease: b.minRemainingShelfLifeDaysAtRelease,
      isApproved: !!b.approveImmediately,
      approvedAtUtc: b.approveImmediately ? '2026-12-18T08:00:00Z' : null,
      isActive: true,
      concurrencyStamp: `slr-${rules.length + 1}-${Date.now()}`,
    };
    if (existing) Object.assign(existing, rule);
    else rules.push(rule);
    return ok(rule);
  }
  return undefined;
}
