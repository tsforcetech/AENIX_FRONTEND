import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState } from './mock-api';

/**
 * UX-006: every list row carries its actions (Open, Edit, Print, lifecycle) in one icon cluster. Actions
 * appear only where the contract has the endpoint, the user holds the permission and the status allows it.
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);

const buyer = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: ['pricing.buying_rate.view', 'pricing.buying_rate.manage', 'master.vendor.view'],
};

function seedCards(state: MockState) {
  state.rowActions = true;
  state.masters.vendors = [
    { id: 'vn-1', code: 'GH', name: 'Gulf Haulage', status: 'Active', concurrencyStamp: 'v' },
  ];
  state.masters['buying-rate-cards'] = [
    {
      id: 'brc-1',
      code: 'GH-2026',
      name: 'Gulf Haulage 2026',
      description: null,
      vendorId: 'vn-1',
      vendorName: 'Gulf Haulage',
      currency: 'AED',
      effectiveFrom: '2026-01-01',
      effectiveTo: null,
      version: 3,
      status: 'Active',
      concurrencyStamp: 'brc-s',
      lines: [],
    },
  ];
}

test('row actions: buying rate cards open, edit in the existing editor and deactivate with confirmation', async ({
  page,
}) => {
  const state = await mockApi(page, buyer);
  seedCards(state);
  await signInReal(page);
  await page.goto('/pricing/buying');
  await expect(page.getByRole('heading', { level: 1, name: /buying rate cards/i })).toBeVisible();
  const row = page.getByRole('row', { name: /GH-2026/ });
  await expect(row.getByRole('link', { name: 'Open GH-2026' })).toBeVisible();
  await expect(row.getByRole('button', { name: 'Edit GH-2026' })).toBeVisible();
  await expect(row.getByRole('button', { name: 'Deactivate GH-2026' })).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // Edit opens the same header editor as the card page, and saves with the card's stamp.
  await row.getByRole('button', { name: 'Edit GH-2026' }).click();
  const dlg = page.getByRole('dialog', { name: 'Edit buying rate card' });
  await expect(dlg).toBeVisible();
  await expect(page).toHaveURL(/\/pricing\/buying$/);
  await dlg.getByRole('textbox', { name: /^Name/ }).fill('Gulf Haulage 2026 rev');
  await dlg.getByRole('button', { name: 'Save' }).click();
  await expect(dlg).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/pricing/buying-rate-cards/brc-1',
    body: { name: 'Gulf Haulage 2026 rev', concurrencyStamp: 'brc-s' },
  });

  // Deactivate asks first.
  const sent = state.posts.length;
  await row.getByRole('button', { name: 'Deactivate GH-2026' }).click();
  const confirm = page.getByRole('dialog', { name: 'Deactivate buying rate card' });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Back' }).click();
  // Back sends nothing.
  await expect(confirm).toBeHidden();
  expect(state.posts.length).toBe(sent);
  await row.getByRole('button', { name: 'Deactivate GH-2026' }).click();
  await page
    .getByRole('dialog', { name: 'Deactivate buying rate card' })
    .getByRole('button', { name: 'Deactivate' })
    .click();
  await expect.poll(() => state.posts.at(-1)?.url).toContain('/buying-rate-cards/brc-1/deactivate');
  expect(state.posts.at(-1)?.url).toContain('concurrencyStamp=brc-s');

  // Open goes to the card.
  await page.getByRole('link', { name: 'Open GH-2026' }).click();
  await expect(page).toHaveURL(/\/pricing\/buying\/brc-1$/);
});

test('row actions: a viewer without manage permission sees Open only on rate cards', async ({ page }) => {
  const state = await mockApi(page, { ...buyer, permissions: ['pricing.buying_rate.view'] });
  seedCards(state);
  await signInReal(page);
  await page.goto('/pricing/buying');
  const row = page.getByRole('row', { name: /GH-2026/ });
  await expect(row.getByRole('link', { name: 'Open GH-2026' })).toBeVisible();
  await expect(row.getByRole('button', { name: /^(Edit|Deactivate) / })).toHaveCount(0);
});

const seller = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: ['commercial.quotation.view', 'commercial.quotation.manage', 'master.customer.view'],
};

const quote = (id: string, no: string, status: string) => ({
  id,
  quotationNumber: no,
  customerId: 'cust-1',
  customerName: 'Acme Trading',
  customerCode: 'ACME',
  quotationDate: '2026-12-09',
  validUntil: '2026-12-31',
  currency: 'AED',
  status,
  currentRevisionNumber: 1,
  subtotalAmount: 250,
  concurrencyStamp: `${id}-s`,
  lines: [
    {
      id: `${id}-l1`,
      revisionNumber: 1,
      serviceId: 'svc-1',
      serviceCode: 'STOR',
      serviceName: 'Storage',
      description: 'Pallet storage',
      quantity: 20,
      unitOfMeasure: 'PLT',
      currency: 'AED',
      unitSellingPrice: 12.5,
      lineAmount: 250,
      rateSourceType: 'Manual',
      isUnpriced: false,
    },
  ],
});

test('row actions: quotations show Edit only on Draft rows, and Edit opens the full edit screen', async ({
  page,
}) => {
  const state = await mockApi(page, seller);
  state.masters.customers = [
    { id: 'cust-1', code: 'ACME', name: 'Acme Trading', status: 'Active', concurrencyStamp: 'c' },
  ];
  state.masters.quotations = [quote('qt-1', 'QT-0001', 'Draft'), quote('qt-2', 'QT-0002', 'Approved')];
  await signInReal(page);
  await page.goto('/crm/quotations');
  const draft = page.getByRole('row', { name: /QT-0001/ });
  const approved = page.getByRole('row', { name: /QT-0002/ });
  await expect(draft.getByRole('link', { name: 'Open QT-0001' })).toBeVisible();
  await expect(draft.getByRole('link', { name: 'Edit QT-0001' })).toBeVisible();
  await expect(approved.getByRole('link', { name: 'Open QT-0002' })).toBeVisible();
  await expect(approved.getByRole('link', { name: 'Edit QT-0002' })).toHaveCount(0);
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // DOC-EDIT-1: the row's Edit opens the full edit screen (details and lines, one Save).
  await draft.getByRole('link', { name: 'Edit QT-0001' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit quotation QT-0001' })).toBeVisible();
  await expect(page).toHaveURL(/\/crm\/quotations\/qt-1\/edit$/);
  // An older link (?edit=true on the detail page) lands on the same screen.
  await page.goto('/crm/quotations/qt-1?edit=true');
  await expect(page.getByRole('heading', { level: 1, name: 'Edit quotation QT-0001' })).toBeVisible();
});

test('row actions: a generic master deactivates from the row only after confirmation', async ({ page }) => {
  const state = await mockApi(page, {
    userCategory: 'Internal' as const,
    mfa: 'none' as const,
    permissions: ['master.branch.view', 'master.branch.manage'],
  });
  await signInReal(page);
  await page.goto('/data/branches');
  const row = page.getByRole('row', { name: /DXB/ });
  await expect(row.getByRole('button', { name: 'Edit DXB' })).toBeVisible();
  const sent = state.posts.length;
  await row.getByRole('button', { name: 'Deactivate DXB' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg).toBeVisible();
  // A short form (only a reason) is a small centred popup, not a side drawer.
  await expect(dlg).not.toHaveAttribute('data-drawer', '');
  const box = (await dlg.boundingBox())!;
  const vw = page.viewportSize()!.width;
  expect(box.width).toBeLessThanOrEqual(520);
  expect(Math.abs(box.x + box.width / 2 - vw / 2)).toBeLessThan(4);
  expect(state.posts.length).toBe(sent);
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByRole('cell', { name: 'DXB', exact: true })).toHaveCount(0);
  expect(state.posts.at(-1)).toMatchObject({ url: '/api/v1/master/branches/b-1/deactivate' });
});
