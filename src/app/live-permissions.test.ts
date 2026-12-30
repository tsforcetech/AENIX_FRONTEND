import { CONTRACT_PERMISSION_CODES, gateMismatch } from '@/shared/auth/operation-permissions';
import { gateAllows } from '@/shared/permissions/permissions';
import { LIVE_ROUTES, liveRouteFor } from './live';
import { LIVE_STAFF_MODULES, filterNav } from './live-menu';
import type { NavItem } from './navigation';
import { SETTINGS_SECTIONS } from './settings-catalog';

/**
 * R3-PERM (handoff C1): menu and route gates follow the contract x-permission of the operation each screen
 * opens with (AENIX contracts/openapi, backend 38d52f3). A typo or an invented code fails here.
 */
const menuItems: NavItem[] = LIVE_STAFF_MODULES.flatMap((g) => g.items);
const settingsLinks = SETTINGS_SECTIONS.flatMap((s) => s.links);
const codesOf = (g: { permission?: string; anyPermission?: readonly string[] }) => [
  ...(g.permission ? [g.permission] : []),
  ...(g.anyPermission ?? []),
];

describe('live permission gates vs contract x-permission', () => {
  it('every permission code in live.ts, live-menu.ts and settings-catalog.ts exists in the contract', () => {
    const used = new Set([
      ...LIVE_ROUTES.flatMap(codesOf),
      ...menuItems.flatMap((i) => [...codesOf(i), ...(i.create?.permission ? [i.create.permission] : [])]),
      ...settingsLinks.flatMap(codesOf),
    ]);
    expect(used.size).toBeGreaterThan(50);
    expect([...used].filter((c) => !CONTRACT_PERMISSION_CODES.has(c))).toEqual([]);
  });

  it('every live route with a declared operation gates exactly on its x-permission', () => {
    const declared = LIVE_ROUTES.filter((r) => r.api);
    expect(declared.length).toBeGreaterThan(120);
    const wrong = declared.map((r) => [r.path, gateMismatch(r, r.api!)]).filter(([, why]) => why);
    expect(wrong).toEqual([]);
  });

  it('every staff route that carries a permission declares its operation', () => {
    const staff = LIVE_ROUTES.filter((r) => r.actors.includes('staff') && (r.permission || r.anyPermission));
    expect(staff.filter((r) => !r.api).map((r) => r.path)).toEqual([]);
  });

  it('menu items and settings links gate the same way as the screen they open', () => {
    const wrong = [...menuItems, ...settingsLinks]
      .map((i) => {
        const r = liveRouteFor(i.to);
        return r?.api ? [i.to, gateMismatch(i, r.api)] : [i.to, ''];
      })
      .filter(([, why]) => why);
    expect(wrong).toEqual([]);
  });

  it('a menu item is never shown to a user the screen would refuse', () => {
    for (const i of [...menuItems, ...settingsLinks]) {
      const r = liveRouteFor(i.to);
      if (!r) continue;
      // Grant exactly the item's own codes, one at a time: the route must accept each of them.
      const codes = codesOf(i);
      for (const c of codes.length ? codes : ['__none__'])
        if (gateAllows(i, (x) => x === c))
          expect([i.to, gateAllows(r, (x) => x === c)]).toEqual([i.to, true]);
    }
  });
});

describe('filterNav with contract gates', () => {
  const visible = (codes: string[]) =>
    filterNav(LIVE_STAFF_MODULES, (c) => codes.includes(c)).flatMap((g) => g.items.map((i) => i.label));

  it('hides items for a user lacking their codes', () => {
    const v = visible(['commercial.quotation.view']);
    expect(v).toContain('Quotations');
    expect(v).toContain('Rate lookup');
    expect(v).not.toContain('Buying rate cards');
    expect(v).not.toContain('Price overrides');
    expect(v).not.toContain('Jobs');
  });

  it('rate lookup shows for any of the five codes and not otherwise', () => {
    for (const c of [
      'pricing.buying_rate.view',
      'pricing.selling_rate.view',
      'pricing.price_list.view',
      'commercial.quotation.manage',
      'commercial.quotation.view',
    ])
      expect(visible([c])).toContain('Rate lookup');
    expect(visible(['pricing.history.view'])).not.toContain('Rate lookup');
  });

  it('payables and financial reports open for any of their tab codes', () => {
    expect(visible(['finance.ap.view'])).toContain('Payables');
    expect(visible(['finance.vat.view'])).toContain('Financial reports');
    expect(visible(['finance.invoice.view'])).not.toContain('Payables');
  });
});
