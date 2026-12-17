import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal } from './mock-api';

const DIR = '/tmp/claude-0/-home-user/88268251-27f1-5712-ae1b-1077f83e8694/scratchpad/shots';
const perms = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    ...['quotation.view', 'quotation.manage', 'quotation.submit', 'quotation.manual_price'].map((s) => `commercial.${s}`),
    'master.customer.view',
    'master.service.view',
    'master.reference.view',
    'master.warehouse.view',
  ],
};

for (const [tag, width, height] of [
  ['desktop', 1440, 900],
  ['phone', 390, 844],
] as const) {
  test(`qf shots ${tag}`, async ({ page }: { page: Page }) => {
    await page.setViewportSize({ width, height });
    const state = await mockApi(page, perms);
    await page.clock.setFixedTime(new Date(2026, 11, 17, 10, 0, 0));
    state.masters.customers = [
      { id: 'cust-1', code: 'C001', name: 'Sample Foods', status: 'Active', concurrencyStamp: 'c', contacts: [], addresses: [] },
    ];
    state.masters.services = [
      { id: 'svc-cs', code: 'CHL', name: 'Chiller storage', status: 'Active', uomCode: 'PLT', concurrencyStamp: 's' },
      { id: 'svc-in', code: 'HIN', name: 'Inbound handling', status: 'Active', uomCode: 'PLT', concurrencyStamp: 's' },
      { id: 'svc-out', code: 'HOUT', name: 'Outbound handling', status: 'Active', uomCode: 'PLT', concurrencyStamp: 's' },
      { id: 'svc-dep', code: 'DEP', name: 'Security deposit', status: 'Active', uomCode: 'UNIT', concurrencyStamp: 's' },
    ];
    state.masters.uoms = [
      { id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true },
      { id: 'u-2', code: 'UNIT', name: 'Unit', isActive: true },
    ];
    state.masters.warehouses = [{ id: 'wh-1', code: 'WH1', name: 'Main warehouse', status: 'Active' }];
    await signInReal(page);
    await page.goto('/crm/quotations/new');
    const form = page.getByRole('form', { name: 'New quotation' });
    await pick(form.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
    await form.getByRole('button', { name: 'Valid for 15 days' }).click();
    await expect(form.getByRole('combobox', { name: 'Service line 1' })).toBeEnabled();
    await form.getByRole('button', { name: 'Chiller storage' }).click();
    await expect(form.getByRole('textbox', { name: 'Price line 4', exact: true })).toHaveValue('12.5');
    await form.getByRole('textbox', { name: 'Cargo type' }).fill('Fresh produce');
    await page.screenshot({ path: `${DIR}/qf-${tag}-new-chiller.png`, fullPage: true });
    // price box states: typed over with reason (1), later (2), agreed (3)
    await form.getByRole('textbox', { name: 'Price line 1', exact: true }).fill('9.75');
    await form.getByRole('textbox', { name: 'Reason for this price (line 1)' }).fill('Volume commitment');
    await form.getByRole('button', { name: 'Price later line 2' }).click();
    await page.getByRole('region', { name: 'Items' }).screenshot({ path: `${DIR}/qf-${tag}-price-box.png` });
    for (const n of ['Offered facility', 'Scope of services', 'Commercial conditions', 'Required documents', 'General terms'])
      await form.getByRole('button', { name: new RegExp(`^${n}`) }).click();
    await page.getByRole('region', { name: 'Proposal' }).screenshot({ path: `${DIR}/qf-${tag}-proposal-open.png` });
    await page.keyboard.press('Control+s');
    await expect(page.getByRole('heading', { level: 1, name: /^Quotation QT-/ })).toBeVisible();
    await page.screenshot({ path: `${DIR}/qf-${tag}-detail.png`, fullPage: true });
  });
}
