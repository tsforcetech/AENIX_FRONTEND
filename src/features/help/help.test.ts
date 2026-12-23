import { describe, expect, it } from 'vitest';
import { HELP_MODULES } from './help-content';
import { HELP_ROUTE_NAMES, helpFor } from './help-routes';

describe('in-app help', () => {
  it('maps every route entry to a real help screen', () => {
    const names = new Set(HELP_MODULES.flatMap((m) => m.screens.map((s) => s.n)));
    for (const n of HELP_ROUTE_NAMES) expect(names.has(n), n).toBe(true);
  });

  it('picks the most specific screen for a path', () => {
    expect(helpFor('/ops/warehouse/lots')?.n).toBe('Lots & expiry');
    expect(helpFor('/ops/warehouse')?.n).toBe('Warehouse');
    expect(helpFor('/crm/quotations/123')?.n).toBe('Quotations');
    expect(helpFor('/finance/docs/sales-invoices/')?.n).toBe('Invoices');
    expect(helpFor('/finance')?.n).toBe('Finance workbench');
    expect(helpFor('/crm/pipelines')?.n).toBe('Enquiry pipelines');
  });

  it('falls back to masters help under /data and to nothing elsewhere', () => {
    expect(helpFor('/data/vehicles')?.n).toBe('Masters');
    expect(helpFor('/nowhere')).toBeUndefined();
  });
});
