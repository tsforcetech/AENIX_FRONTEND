import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState, type MockUser } from './mock-api';

/**
 * DOC-EDIT-1: one Edit screen, one Save for quotations and sales orders. Edit opens the same full screen
 * as New with the saved header and lines; one Save sends header PUT → line DELETEs → line PUTs → line
 * POSTs in turn, each with the latest concurrency stamp.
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
  expect(sent.map((p) => p.url)).toEqual([
    '/api/v1/commercial/quotations/qt-1',
    '/api/v1/commercial/quotations/qt-1/lines/ql-3?concurrencyStamp=q%2B',
    '/api/v1/commercial/quotations/qt-1/lines/ql-1?concurrencyStamp=q%2B%2B',
    '/api/v1/commercial/quotations/qt-1/lines?concurrencyStamp=q%2B%2B%2B',
  ]);
  // Header: only the update request's fields; the proposal is untouched so it is not sent.
  expect(sent[0]!.body).toMatchObject({
    contactPerson: 'Omar Saleh',
    contactEmail: 'rana@example.com',
    currency: 'AED',
    validUntil: '2026-12-31',
    paymentTermsDays: 30,
    concurrencyStamp: 'q',
  });
  expect(sent[0]!.body).not.toHaveProperty('proposalDetails');
  expect(sent[0]!.body).not.toHaveProperty('customerId');
  // The changed line keeps its saved agreed rate.
  expect(sent[2]!.body).toMatchObject({
    serviceId: 'svc-1',
    description: 'Pallet storage, ambient',
    quantity: 10,
    unitSellingPrice: 12.5,
    rateSourceType: 'SellingNegotiated',
    rateCardId: 'rc-1',
    rateLineId: 'rl-1',
    rateVersion: 2,
    concurrencyStamp: 'q++',
  });
  expect(sent[3]!.body).toMatchObject({
    serviceId: 'svc-1',
    description: 'Shrink wrap',
    quantity: 4,
    unitSellingPrice: 12.5,
    concurrencyStamp: 'q+++',
  });
  // The unchanged manual line (2) was not sent.
  expect(sent.some((p) => p.url.includes('/lines/ql-2'))).toBe(false);
  const lines = page.getByRole('region', { name: 'Lines' });
  await expect(lines.getByText('Pallet storage, ambient')).toBeVisible();
  await expect(lines.getByText('Shrink wrap')).toBeVisible();
  await expect(lines.getByText('Labels')).toHaveCount(0);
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
  expect(sent.map((p) => p.url)).toEqual([
    '/api/v1/commercial/sales-orders/so-1',
    '/api/v1/commercial/sales-orders/so-1/lines/sol-2?concurrencyStamp=ss-1%2B',
    '/api/v1/commercial/sales-orders/so-1/lines/sol-1',
    '/api/v1/commercial/sales-orders/so-1/lines',
  ]);
  expect(sent[0]!.body).toMatchObject({
    customerContactId: 'ct-1',
    customerPoRef: 'PO-2',
    originLocation: 'Jebel Ali',
    // Fields the screen does not edit go back as saved.
    ownerUserId: 'u-7',
    projectId: null,
    concurrencyStamp: 'ss-1',
  });
  expect(sent[2]!.body).toMatchObject({
    description: 'Pallet storage, chilled',
    orderedQuantity: 20,
    unitSellingPrice: 10,
    rateSourceType: 'Manual',
    manualPriceReason: 'Spot deal',
    billingProfileId: null,
    concurrencyStamp: 'ss-1++',
  });
  // The line PUT answers with the line only, so the order is read again for the next stamp.
  expect(sent[3]!.body).toMatchObject({
    line: { serviceId: 'svc-1', description: 'Shrink wrap', orderedQuantity: 2, unitSellingPrice: 12.5 },
    concurrencyStamp: 'ss-1+++',
  });
  const lines = page.getByRole('region', { name: 'Lines' });
  await expect(lines.getByText('Pallet storage, chilled')).toBeVisible();
  await expect(lines.getByText('Shrink wrap')).toBeVisible();
  await expect(lines.getByText('Handling in')).toHaveCount(0);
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
