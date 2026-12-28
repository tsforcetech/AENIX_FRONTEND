import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { openMenu } from './helpers';

/** FE-INT-04-B: sales orders (OP006) against a simulated AENIX API. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const C = (s: string) => `commercial.${s}`;
const seller = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    ...[
      'quotation.view',
      'sales_order.view',
      'sales_order.manage',
      'sales_order.convert',
      'sales_order.confirm',
      'sales_order.cancel',
      'sales_order.amend',
      'sales_order.amend_approve',
      'sales_order.manual_price',
      'sales_order.history',
    ].map(C),
    'master.customer.view',
    'master.service.view',
    'master.reference.view',
  ],
};

function seed(state: MockState) {
  state.masters.customers = [
    {
      id: 'cust-1',
      code: 'ACME',
      name: 'Acme Trading',
      status: 'Active',
      concurrencyStamp: 'c',
      contacts: [
        { id: 'ct-0', fullName: 'Old Contact', isPrimary: false, status: 'Inactive' },
        {
          id: 'ct-1',
          fullName: 'Rana Haddad',
          jobTitle: 'Logistics manager',
          isPrimary: true,
          status: 'Active',
        },
      ],
      addresses: [
        {
          id: 'ad-1',
          addressType: 'Billing',
          addressLine1: 'Office 12, Al Quoz',
          city: 'Dubai',
          countryCode: 'AE',
          isDefault: true,
          status: 'Active',
        },
      ],
    },
  ];
  state.masters.services = [
    { id: 'svc-1', code: 'STOR', name: 'Storage', status: 'Active', concurrencyStamp: 's' },
  ];
  state.masters.uoms = [{ id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true }];
}

test('sales orders: create a direct order, price a line, confirm, check billing, amend the quantity', async ({
  page,
}) => {
  const state = await mockApi(page, seller);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await openMenu(page, 'Sales');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Sales orders' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sales orders' })).toBeVisible();
  await page.getByRole('button', { name: 'New sales order' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'New sales order' })).toBeVisible();
  await page.getByRole('button', { name: 'Save and confirm' }).click();
  await expect(page.locator('[data-error-summary]')).toContainText('Choose the customer.');
  await pick(page.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
  // The customer's primary contact and default address are filled in.
  await expect(page.getByRole('combobox', { name: 'Contact person' })).toHaveValue('ct-1');
  await expect(page.getByRole('combobox', { name: 'Customer address' })).toHaveValue('ad-1');
  await page.getByRole('textbox', { name: 'Customer PO reference' }).fill('PO-44821');
  await page.getByRole('textbox', { name: 'Origin / location' }).fill('Jebel Ali WH 3');

  await pick(page.getByRole('combobox', { name: 'Service line 1' }), 'svc-1');
  await page.getByRole('textbox', { name: 'Quantity line 1' }).fill('40');
  await pick(page.getByRole('combobox', { name: 'Unit line 1' }), 'PLT');
  await page.getByRole('textbox', { name: 'Description line 1' }).fill('Pallet storage per month');
  await expect(page.getByRole('cell', { name: '500.00', exact: true })).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Save and confirm' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sales order SO-261209-143005' })).toBeVisible();
  await expect(page.getByText('Sales order confirmed')).toBeVisible();
  const created = state.posts.find((x) => x.url === '/api/v1/commercial/sales-orders')!;
  expect(created.body).toMatchObject({
    orderNumber: 'SO-261209-143005',
    customerId: 'cust-1',
    customerContactId: 'ct-1',
    customerAddressId: 'ad-1',
    customerPoRef: 'PO-44821',
    originLocation: 'Jebel Ali WH 3',
    currency: 'AED',
    contractId: null,
    transportMode: null,
    lines: [
      {
        serviceId: 'svc-1',
        description: 'Pallet storage per month',
        orderedQuantity: 40,
        unitOfMeasure: 'PLT',
        currency: 'AED',
        unitSellingPrice: 12.5,
        rateSourceType: 'SellingNegotiated',
        rateCardId: 'rc-1',
        isUnpriced: false,
        billingProfileId: null,
        transportMode: null,
      },
    ],
  });
  expect(state.posts.at(-1)!).toMatchObject({
    url: '/api/v1/commercial/sales-orders/so-1/confirm',
    body: { concurrencyStamp: 'ss-1', notes: null },
  });
  await expect(page.getByText('AED 500.00').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add line' })).toHaveCount(0);

  await page.getByRole('tab', { name: 'Billing' }).click();
  await expect(page.getByText('Invoice amounts are not available until FIN-001 is approved.')).toBeVisible();
  await expect(page.getByText('Not available').first()).toBeVisible();

  await page.getByRole('button', { name: 'New amendment' }).first().click();
  const ad = page.getByRole('dialog');
  await ad.getByRole('button', { name: 'Save amendment' }).click();
  await expect(ad.getByText('Choose the line.')).toBeVisible();
  await pick(ad.getByLabel(/^Line/), 'sol-1');
  await ad.getByRole('textbox', { name: 'New quantity' }).fill('50');
  await ad.getByRole('textbox', { name: 'Reason', exact: true }).fill('Customer added pallets');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await ad.getByRole('button', { name: 'Save amendment' }).click();
  await expect(page.getByText('Amendment saved as draft')).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    amendmentNumber: 'SOA-261209-143005',
    amendmentType: 'QuantityChange',
    affectedLineId: 'sol-1',
    proposedValueJson: '{"orderedQuantity":50}',
    reason: 'Customer added pallets',
    effectiveDate: null,
    concurrencyStamp: 'ss-1+',
  });

  await page.getByRole('tab', { name: 'Amendments' }).click();
  await page.getByRole('button', { name: 'Submit SOA-261209-143005' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByText('Amendment submitted')).toBeVisible();
  await page.getByRole('button', { name: 'Approve or reject SOA-261209-143005' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Record decision' }).click();
  await expect(page.getByText('Decision recorded')).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    decision: 'Approved',
    contentFingerprint: 'a'.repeat(64),
  });
  await page.getByRole('button', { name: 'Activate SOA-261209-143005' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Activate' }).click();
  await expect(page.getByText('Amendment activated')).toBeVisible();
  await expect(page.getByText('Version 2')).toBeVisible();
  await expect(page.getByText('AED 625.00').first()).toBeVisible();
});

test('sales orders: order part of an accepted quotation', async ({ page }) => {
  const state = await mockApi(page, seller);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  state.masters.quotations = [
    {
      id: 'qt-9',
      quotationNumber: 'QT-9',
      customerId: 'cust-1',
      customerName: 'Acme Trading',
      currency: 'AED',
      status: 'Accepted',
      subtotalAmount: 400,
      concurrencyStamp: 'q',
      lines: [
        {
          id: 'ql-1',
          serviceId: 'svc-1',
          description: 'Pallet storage',
          quantity: 20,
          unitOfMeasure: 'PLT',
          currency: 'AED',
          unitSellingPrice: 20,
          rateSourceType: 'Manual',
          isUnpriced: false,
        },
      ],
    },
  ];
  await signInReal(page);
  await page.goto('/crm/sales-orders');
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'New sales order from a quotation' }).click();
  const fd = page.getByRole('dialog');
  await pick(fd.getByLabel('Accepted quotation'), 'qt-9');
  await expect(fd.getByText('20 of 20 PLT')).toBeVisible();
  await fd.getByRole('textbox', { name: 'Order now Pallet storage' }).fill('25');
  await fd.getByRole('button', { name: 'Create sales order' }).click();
  await expect(fd.getByText('Pallet storage: order between 0 and 20.')).toBeVisible();
  await fd.getByRole('textbox', { name: 'Order now Pallet storage' }).fill('10');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await fd.getByRole('button', { name: 'Create sales order' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sales order SO-261209-143005' })).toBeVisible();
  const body = state.posts.at(-1)!.body as Record<string, unknown>;
  expect(body).toMatchObject({
    quotationId: 'qt-9',
    orderNumber: 'SO-261209-143005',
    lineAllocations: [{ quotationLineId: 'ql-1', quantityToConvert: 10 }],
  });
  expect(String(body.idempotencyKey)).toMatch(/.{8,}/);
  await expect(page.getByRole('link', { name: 'Quotation QT-9' })).toBeVisible();
  await expect(page.getByText('AED 200.00').first()).toBeVisible();
  // DOC-EDIT-1: lines from a quotation keep their quotation price — on the Edit screen they can only be removed.
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Edit sales order SO-261209-143005' }),
  ).toBeVisible();
  const quotedTable = page.getByRole('table', { name: 'Lines from the quotation' });
  await expect(quotedTable.getByText('Pallet storage')).toBeVisible();
  await expect(page.getByText(/come from quotation QT-9/)).toBeVisible();
  await expect(quotedTable.getByRole('button', { name: 'Remove Pallet storage' })).toBeEnabled();
  await expect(page.getByRole('combobox', { name: 'Service line 1' })).toHaveCount(0);
});

test('sales orders: hidden and denied without permission', async ({ page }) => {
  await mockApi(page, { userCategory: 'Internal', mfa: 'none', permissions: ['master.customer.view'] });
  await signInReal(page);
  await page.goto('/home');
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Sales orders' }),
  ).toHaveCount(0);
  await page.goto('/crm/sales-orders');
  await expect(page.getByText(/Access denied|You do not have permission/).first()).toBeVisible();
});
