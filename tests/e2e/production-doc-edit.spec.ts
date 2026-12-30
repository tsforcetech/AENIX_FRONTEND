import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState, type MockUser } from './mock-api';

/**
 * DOC-EDIT-1 / R3-COM: one Edit screen, one Save for quotations and sales orders. Edit opens the same full
 * screen as New with the saved header and lines; one Save sends ONE atomic request —
 * PUT …/quotations/{id}/full or PUT …/sales-orders/{id}/full — with the header and the complete line
 * collection (saved id → update, left out → removed, id null → added). On a refusal nothing is saved and
 * the edits stay on screen.
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);

const user: MockUser = {
  userCategory: 'Internal',
  mfa: 'none',
  permissions: [
    ...[
      'quotation.view',
      'quotation.manage',
      'quotation.manual_price',
      'quotation.submit',
      'sales_order.view',
      'sales_order.manage',
      'sales_order.manual_price',
      'sales_order.confirm',
    ].map((p) => `commercial.${p}`),
    'master.customer.view',
    'master.service.view',
    'master.reference.view',
  ],
};

const qLine = (n: number, description: string, extra: Record<string, unknown> = {}) => ({
  id: `ql-${n}`,
  revisionNumber: 1,
  serviceId: 'svc-1',
  serviceCode: 'STOR',
  serviceName: 'Storage',
  description,
  quantity: 10,
  unitOfMeasure: 'PLT',
  currency: 'AED',
  unitSellingPrice: 12.5,
  lineAmount: 125,
  rateSourceType: 'SellingNegotiated',
  rateCardId: 'rc-1',
  rateLineId: 'rl-1',
  rateVersion: 2,
  isUnpriced: false,
  remarks: null,
  ...extra,
});

const quote = (id: string, no: string, status: string) => ({
  id,
  quotationNumber: no,
  quotationDate: '2026-12-09',
  customerId: 'cust-1',
  customerCode: 'ACME',
  customerName: 'Acme Trading',
  enquiryId: null,
  enquiryNumber: null,
  contactPerson: 'Rana Haddad',
  contactEmail: 'rana@example.com',
  contactPhone: null,
  currency: 'AED',
  validFrom: '2026-12-09',
  validUntil: '2026-12-31',
  paymentTermsDays: 30,
  commercialTerms: null,
  remarks: null,
  currentRevisionNumber: 1,
  status,
  subtotalAmount: 300,
  concurrencyStamp: 'q',
  contentFingerprint: null,
  lines: [
    qLine(1, 'Pallet storage'),
    qLine(2, 'Handling in', {
      rateSourceType: 'Manual',
      rateCardId: null,
      rateLineId: null,
      rateVersion: null,
      unitSellingPrice: 5,
      lineAmount: 50,
      manualPriceReason: 'Spot deal',
    }),
    qLine(3, 'Labels'),
  ],
});

const soLine = (n: number, description: string, qty: number, price: number) => ({
  id: `sol-${n}`,
  versionNumber: 1,
  serviceId: 'svc-1',
  serviceCode: 'STOR',
  serviceName: 'Storage',
  serviceCategory: 'Warehouse',
  description,
  orderedQuantity: qty,
  unitOfMeasure: 'PLT',
  currency: 'AED',
  unitSellingPrice: price,
  commercialAmount: qty * price,
  cancelledQuantity: 0,
  remainingQuantity: qty,
  rateSourceType: 'Manual',
  manualPriceReason: 'Spot deal',
  isUnpriced: false,
  sourceQuotationLineId: null,
  billingProfileId: null,
  executionMethodCode: null,
  transportMode: null,
  expectedServiceDate: null,
});

const order = (id: string, no: string, status: string) => ({
  id,
  orderNumber: no,
  orderDate: '2026-12-09',
  customerId: 'cust-1',
  customerCode: 'ACME',
  customerName: 'Acme Trading',
  customerContactId: 'ct-1',
  customerAddressId: null,
  customerPoRef: 'PO-1',
  customerExternalRef: null,
  sourceType: 'Direct',
  quotationId: null,
  quotationNumber: null,
  contractId: null,
  contractNumber: null,
  projectId: null,
  divisionId: null,
  ownerUserId: 'u-7',
  currency: 'AED',
  expectedServiceDate: null,
  transportMode: null,
  originLocation: 'Jebel Ali',
  destinationLocation: null,
  notes: null,
  commercialStatus: status,
  executionStatus: 'Unavailable',
  billingStatus: 'Unavailable',
  currentVersionNumber: status === 'Draft' ? 0 : 1,
  confirmedAtUtc: null,
  cancelledAtUtc: null,
  cancellationReason: null,
  subtotalAmount: 400,
  concurrencyStamp: 'ss-1',
  lines: [soLine(1, 'Pallet storage', 20, 10), soLine(2, 'Handling in', 10, 10), soLine(3, 'Labels', 10, 10)],
});

function seed(state: MockState) {
  state.masters.customers = [
    {
      id: 'cust-1',
      code: 'ACME',
      name: 'Acme Trading',
      status: 'Active',
      paymentTermsDays: 60,
      concurrencyStamp: 'c',
      contacts: [{ id: 'ct-1', fullName: 'Rana Haddad', isPrimary: true, status: 'Active' }],
      addresses: [],
    },
  ];
  state.masters.services = [
    { id: 'svc-1', code: 'STOR', name: 'Storage', uomCode: 'PLT', status: 'Active', concurrencyStamp: 's' },
  ];
  state.masters.uoms = [{ id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true }];
  state.masters.quotations = [quote('qt-1', 'QT-0001', 'Draft'), quote('qt-2', 'QT-0002', 'Approved')];
  state.masters.salesOrders = [order('so-1', 'SO-0001', 'Draft'), order('so-2', 'SO-0002', 'Confirmed')];
}

test('quotation: Edit changes the header, one line, removes one and adds one in one Save', async ({
  page,
}) => {
  const state = await mockApi(page, user);
  seed(state);
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation QT-0001' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit quotation QT-0001' })).toBeVisible();
  await expect(page).toHaveURL(/\/crm\/quotations\/qt-1\/edit$/);

  // The same screen as New, filled in; what the update cannot change is read-only with a note.
  const customer = page.getByRole('textbox', { name: 'Customer' });
  await expect(customer).toHaveValue('Acme Trading');
  await expect(customer).toHaveAttribute('readonly', '');
  await expect(customer).toHaveAccessibleDescription(/Can’t be changed after saving/);
  await expect(page.getByRole('textbox', { name: 'Quotation number' })).toHaveValue('QT-0001');
  await expect(page.getByRole('textbox', { name: 'Attention' })).toHaveValue('Rana Haddad');
  // The saved terms stay (the customer's 60 days are not applied again).
  await expect(page.getByRole('textbox', { name: 'Payment terms (days)' })).toHaveValue('30');
  await expect(page.getByRole('textbox', { name: 'Description line 3' })).toHaveValue('Labels');
  // Saved prices stand: the agreed rate and the manual price are shown as saved.
  await expect(page.getByRole('textbox', { name: 'Price line 1' })).toHaveValue('12.5');
  await expect(page.getByRole('textbox', { name: 'Price line 2' })).toHaveValue('5');
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // Leaving with changes asks first.
  await page.getByRole('textbox', { name: 'Attention' }).fill('Omar Saleh');
  await page.getByRole('main').getByRole('link', { name: 'Quotations' }).first().click();
  const ask = page.getByRole('dialog', { name: 'Discard changes?' });
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit quotation QT-0001' })).toBeVisible();

  await page.getByRole('textbox', { name: 'Description line 1' }).fill('Pallet storage, ambient');
  await page.getByRole('button', { name: 'Remove line 3' }).click();
  await page.getByRole('button', { name: 'Add new row' }).click();
  await pick(page.getByRole('combobox', { name: 'Service line 3' }), 'svc-1');
  await page.getByRole('textbox', { name: 'Quantity line 3' }).fill('4');
  await page.getByRole('textbox', { name: 'Description line 3' }).fill('Shrink wrap');
  await expect(page.getByRole('textbox', { name: 'Price line 3' })).toHaveValue('12.5');

  const before = state.posts.length;
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation QT-0001' })).toBeVisible();
  await expect(page.getByText('Quotation saved')).toBeVisible();
  const sent = state.posts.slice(before).filter((p) => !p.url.endsWith('/select-rate'));
  // ONE request for the whole save.
  expect(sent.map((p) => p.url)).toEqual(['/api/v1/commercial/quotations/qt-1/full']);
  const body = sent[0]!.body as Record<string, unknown> & { lines: Record<string, unknown>[] };
  // Header: the update request's fields with the loaded stamp; the proposal is untouched so it is not sent.
  expect(body).toMatchObject({
    contactPerson: 'Omar Saleh',
    contactEmail: 'rana@example.com',
    currency: 'AED',
    validUntil: '2026-12-31',
    paymentTermsDays: 30,
    commercialTerms: null,
    remarks: null,
    concurrencyStamp: 'q',
  });
  expect(body).not.toHaveProperty('proposalDetails');
  expect(body).not.toHaveProperty('customerId');
  // The complete line collection: line 3 is left out (removed), the new line has id null.
  expect(body.lines.map((l) => l.id)).toEqual(['ql-1', 'ql-2', null]);
  // The changed line keeps its saved agreed rate.
  expect(body.lines[0]).toMatchObject({
    serviceId: 'svc-1',
    description: 'Pallet storage, ambient',
    quantity: 10,
    unitSellingPrice: 12.5,
    rateSourceType: 'SellingNegotiated',
    rateCardId: 'rc-1',
    rateLineId: 'rl-1',
    rateVersion: 2,
  });
  // The unchanged manual line goes back as saved; cost fields are left out (the server keeps the cost).
  expect(body.lines[1]).toMatchObject({
    rateSourceType: 'Manual',
    unitSellingPrice: 5,
    manualPriceReason: 'Spot deal',
  });
  for (const k of [
    'costSourceType',
    'estimatedUnitCost',
    'costCurrency',
    'costRateCardId',
    'manualCostReason',
  ])
    expect(body.lines[1]).not.toHaveProperty(k);
  expect(body.lines[2]).toMatchObject({
    serviceId: 'svc-1',
    description: 'Shrink wrap',
    quantity: 4,
    unitSellingPrice: 12.5,
  });
  const lines = page.getByRole('region', { name: 'Lines' });
  await expect(lines.getByText('Pallet storage, ambient')).toBeVisible();
  await expect(lines.getByText('Shrink wrap')).toBeVisible();
  await expect(lines.getByText('Labels')).toHaveCount(0);
});

test('quotation: a refused save keeps every edit and saves nothing; a stale stamp offers Reload', async ({
  page,
}) => {
  const state = await mockApi(page, user);
  seed(state);
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1/edit');
  await expect(page.getByRole('heading', { level: 1, name: 'Edit quotation QT-0001' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Description line 1' }).fill('Pallet storage, ambient');
  await page.getByRole('button', { name: 'Remove line 3' }).click();

  // 400: the server refuses one line — nothing is saved, the reason is shown, the edits stay.
  state.masters.services![0]!.status = 'Inactive';
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Could not save: Service svc-1 not found or is inactive.')).toBeVisible();
  await expect(page.getByText(/Nothing was saved\. Your changes are still here/)).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Description line 1' })).toHaveValue(
    'Pallet storage, ambient',
  );
  await expect(page.getByRole('textbox', { name: 'Description line 3' })).toHaveCount(0);
  const q = state.masters.quotations![0]!;
  expect((q.lines as { description: string }[]).map((l) => l.description)).toEqual([
    'Pallet storage',
    'Handling in',
    'Labels',
  ]);
  expect(q.concurrencyStamp).toBe('q');
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // 409: someone else saved meanwhile — Reload opens the latest version.
  state.masters.services![0]!.status = 'Active';
  q.concurrencyStamp = 'q-other';
  q.contactPerson = 'Changed elsewhere';
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText(/Someone changed this document after you opened it/)).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Description line 1' })).toHaveValue(
    'Pallet storage, ambient',
  );
  await page.getByRole('button', { name: 'Reload the latest version' }).click();
  await expect(page.getByRole('textbox', { name: 'Attention' })).toHaveValue('Changed elsewhere');
  await expect(page.getByRole('textbox', { name: 'Description line 1' })).toHaveValue('Pallet storage');
});

test('quotation: line details carry discount and charge wording in the same one Save', async ({ page }) => {
  const state = await mockApi(page, user);
  seed(state);
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1/edit');
  await expect(page.getByRole('heading', { level: 1, name: 'Edit quotation QT-0001' })).toBeVisible();
  await page.getByRole('button', { name: 'Line details line 1' }).click();
  const d1 = page.getByRole('group', { name: 'Line 1 details' });
  await d1.getByRole('textbox', { name: 'Line discount (%)' }).fill('10');
  await d1.getByRole('combobox', { name: 'Charge type' }).selectOption('Recurring');
  await d1.getByRole('textbox', { name: 'Rate shown as' }).fill('AED 12.50 / pallet / month');
  await d1.getByRole('textbox', { name: /Minimum charge/ }).fill('250');
  await d1.getByRole('textbox', { name: 'Charging period' }).fill('Monthly');
  // Without cost visibility only the planned vendor is offered (no cost source).
  await expect(d1.getByLabel('Planned vendor')).toBeVisible();
  await expect(d1.getByLabel('Estimated cost from')).toHaveCount(0);
  await expect((await axe(page).analyze()).violations).toEqual([]);
  const before = state.posts.length;
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Quotation saved')).toBeVisible();
  const sent = state.posts.slice(before).filter((p) => !p.url.endsWith('/select-rate'));
  expect(sent).toHaveLength(1);
  const lines = (sent[0]!.body as { lines: Record<string, unknown>[] }).lines;
  expect(lines[0]).toMatchObject({
    id: 'ql-1',
    discountType: 'Percent',
    discountValue: 10,
    chargeKind: 'Recurring',
    rateDisplayText: 'AED 12.50 / pallet / month',
    minimumCharge: 250,
    chargingPeriod: 'Monthly',
  });
  // Lines whose charge wording did not change leave it out.
  expect(lines[1]).not.toHaveProperty('chargeKind');
  await expect(
    page.getByText(/Recurring · AED 12\.50 \/ pallet \/ month · Min\. AED 250\.00 · Monthly/),
  ).toBeVisible();
});

test('quotation: without the manual price permission the price cannot be typed', async ({ page }) => {
  const state = await mockApi(page, {
    ...user,
    permissions: user.permissions.filter((p) => p !== 'commercial.quotation.manual_price'),
  });
  seed(state);
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1/edit');
  await expect(page.getByRole('heading', { level: 1, name: 'Edit quotation QT-0001' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Price line 1' })).toHaveAttribute('readonly', '');
  await page.getByRole('button', { name: 'Add new row' }).click();
  state.noAgreedRate = ['svc-1'];
  await pick(page.getByRole('combobox', { name: 'Service line 4' }), 'svc-1');
  await expect(page.getByText('No agreed rate — ask a manager or price later.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Price line 4' })).toBeDisabled();
});

test('quotation: Edit is only for drafts', async ({ page }) => {
  const state = await mockApi(page, user);
  seed(state);
  await signInReal(page);
  await page.goto('/crm/quotations/qt-2');
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation QT-0002' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
  await page.goto('/crm/quotations/qt-2/edit');
  await expect(page.getByText('Only a draft quotation can be changed')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to quotation QT-0002' })).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);
});

test('sales order: Edit changes the header, one line, removes one and adds one in one Save', async ({
  page,
}) => {
  const state = await mockApi(page, user);
  seed(state);
  await signInReal(page);
  await page.goto('/crm/sales-orders/so-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Sales order SO-0001' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit sales order SO-0001' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Currency' })).toHaveAccessibleDescription(
    /Can’t be changed after saving/,
  );
  await expect(page.getByRole('textbox', { name: 'Customer PO reference' })).toHaveValue('PO-1');
  await expect(page.getByRole('combobox', { name: 'Contact person' })).toHaveValue('ct-1');
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('textbox', { name: 'Customer PO reference' }).fill('PO-2');
  await page.getByRole('textbox', { name: 'Description line 1' }).fill('Pallet storage, chilled');
  await page.getByRole('button', { name: 'Remove line 2' }).click();
  await page.getByRole('button', { name: 'Add new row' }).click();
  await pick(page.getByRole('combobox', { name: 'Service line 3' }), 'svc-1');
  await page.getByRole('textbox', { name: 'Quantity line 3' }).fill('2');
  await page.getByRole('textbox', { name: 'Description line 3' }).fill('Shrink wrap');
  await expect(page.getByRole('textbox', { name: 'Price line 3' })).toHaveValue('12.5');

  const before = state.posts.length;
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sales order SO-0001' })).toBeVisible();
  await expect(page.getByText('Sales order saved')).toBeVisible();
  const sent = state.posts.slice(before).filter((p) => !p.url.endsWith('/select-rate'));
  expect(sent.map((p) => p.url)).toEqual(['/api/v1/commercial/sales-orders/so-1/full']);
  const body = sent[0]!.body as Record<string, unknown> & { lines: Record<string, unknown>[] };
  expect(body).toMatchObject({
    customerContactId: 'ct-1',
    customerPoRef: 'PO-2',
    originLocation: 'Jebel Ali',
    // Fields the screen does not edit go back as saved.
    ownerUserId: 'u-7',
    projectId: null,
    concurrencyStamp: 'ss-1',
  });
  // There is no header currency in the request (it cannot change).
  expect(body).not.toHaveProperty('currency');
  expect(body.lines.map((l) => l.id)).toEqual(['sol-1', 'sol-3', null]);
  expect(body.lines[0]).toMatchObject({
    description: 'Pallet storage, chilled',
    orderedQuantity: 20,
    unitSellingPrice: 10,
    rateSourceType: 'Manual',
    manualPriceReason: 'Spot deal',
    billingProfileId: null,
  });
  for (const k of ['discountType', 'plannedVendorId', 'costSourceType', 'estimatedUnitCost'])
    expect(body.lines[0]).not.toHaveProperty(k);
  expect(body.lines[2]).toMatchObject({
    serviceId: 'svc-1',
    description: 'Shrink wrap',
    orderedQuantity: 2,
    unitSellingPrice: 12.5,
  });
  const lines = page.getByRole('region', { name: 'Lines' });
  await expect(lines.getByText('Pallet storage, chilled')).toBeVisible();
  await expect(lines.getByText('Shrink wrap')).toBeVisible();
  await expect(lines.getByText('Handling in')).toHaveCount(0);
});

test('sales order: a stale stamp saves nothing and keeps the edits', async ({ page }) => {
  const state = await mockApi(page, user);
  seed(state);
  await signInReal(page);
  await page.goto('/crm/sales-orders/so-1/edit');
  await expect(page.getByRole('heading', { level: 1, name: 'Edit sales order SO-0001' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Customer PO reference' }).fill('PO-9');
  state.masters.salesOrders![0]!.concurrencyStamp = 'ss-other';
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText(/Nothing was saved\. Someone changed this document/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload the latest version' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Customer PO reference' })).toHaveValue('PO-9');
  expect(state.masters.salesOrders![0]!.customerPoRef).toBe('PO-1');
  await expect((await axe(page).analyze()).violations).toEqual([]);
});

test('sales order: Edit is only for drafts', async ({ page }) => {
  const state = await mockApi(page, user);
  seed(state);
  await signInReal(page);
  await page.goto('/crm/sales-orders/so-2');
  await expect(page.getByRole('heading', { level: 1, name: 'Sales order SO-0002' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
  await page.goto('/crm/sales-orders/so-2/edit');
  await expect(page.getByText('Only a draft sales order can be changed')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to sales order SO-0002' })).toBeVisible();
});
