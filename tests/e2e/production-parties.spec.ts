import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, pick } from './mock-api';

/** FE-INT-02-B: customers (contacts/addresses), services (cost masking, documents), packages. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const base = ['master.company.view', 'master.reference.view'];

test('customers: category lookup, create, contacts added and removed with the party stamp', async ({
  page,
}) => {
  const state = await mockApi(page, {
    userCategory: 'Internal',
    mfa: 'none',
    permissions: [...base, 'master.customer.view', 'master.customer.manage'],
  });
  state.masters.customers = [
    {
      id: 'cu-1',
      code: 'ACME',
      name: 'Acme Trading',
      categoryCode: 'RETAIL',
      city: 'Dubai',
      trnMasked: '1000****0003',
      status: 'Active',
      concurrencyStamp: 'cs-a',
      contacts: [
        { id: 'ct-1', fullName: 'Sara Khan', email: 'sara@example.test', isPrimary: true, status: 'Active' },
      ],
      addresses: [],
    },
  ];
  await signInReal(page);
  await page.goto('/data/customers');
  await expect(page.getByRole('heading', { level: 1, name: 'Customers' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'ACME', exact: true })).toBeVisible();

  // Create: category comes from the customer-category master (by code).
  await page.getByRole('button', { name: 'New' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Code', exact: true }).fill('BETA');
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Beta Freight');
  await pick(dialog.getByRole('combobox', { name: 'Category', exact: true }), 'RETAIL');
  await expect(dialog.getByRole('textbox', { name: 'Primary contact' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('cell', { name: 'BETA', exact: true })).toBeVisible();
  expect(state.posts.find((p) => p.url === '/api/v1/master/customers')?.body).toMatchObject({
    code: 'BETA',
    categoryCode: 'RETAIL',
    primaryContact: null,
    primaryAddress: null,
    trn: null,
  });

  // Edit: the masked TRN is not echoed back; blank keeps the stored value.
  await page.getByRole('button', { name: 'Edit ACME' }).click();
  await expect(page.getByText('Leave blank to keep the current TRN (1000****0003).')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();

  // Detail: add a contact, then remove one with the party concurrency stamp.
  await page.getByRole('button', { name: 'Open ACME' }).click();
  await expect(page.getByRole('cell', { name: 'Sara Khan', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add contact' }).click();
  await page.getByRole('textbox', { name: 'Full name' }).fill('Omar Ali');
  await page.getByRole('button', { name: 'Add contact' }).last().click();
  await expect(page.getByRole('cell', { name: 'Omar Ali', exact: true })).toBeVisible();
  expect(state.posts.find((p) => p.url === '/api/v1/master/customers/cu-1/contacts')?.body).toMatchObject({
    fullName: 'Omar Ali',
    email: null,
    isPrimary: false,
  });
  await page.getByRole('button', { name: 'Remove Sara Khan' }).click();
  await page.getByRole('button', { name: 'Confirm removal' }).click();
  await expect(page.getByRole('cell', { name: 'Sara Khan', exact: true })).toHaveCount(0);
  expect(state.posts.map((p) => p.url)).toContain(
    '/api/v1/master/customers/cu-1/contacts/ct-1?concurrencyStamp=cs-a%2B',
  );
  expect((await axe(page).analyze()).violations).toEqual([]);
});

const service = {
  id: 'sv-1',
  code: 'FCL',
  name: 'FCL import',
  serviceTypeCode: 'Transport',
  uomCode: 'CNTR',
  standardCost: '120.50',
  internalCostProfileCode: 'CP1',
  standardSellingPrice: '200',
  status: 'Active',
  concurrencyStamp: 'sv-s',
};

test('services: without cost rights edit hides cost (server keeps it, BE-007); readiness and document mappings work', async ({
  page,
}) => {
  const state = await mockApi(page, {
    userCategory: 'Internal',
    mfa: 'none',
    permissions: [...base, 'master.service.view', 'master.service.manage'],
  });
  state.masters.services = [{ ...service }];
  await signInReal(page);
  await page.goto('/data/services');
  await expect(page.getByRole('cell', { name: 'FCL', exact: true })).toBeVisible();
  // BE-007: the server keeps masked cost fields, so editing is allowed with the cost fields hidden.
  await expect(page.getByText('Editing is limited for your account')).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit FCL' }).click();
  await expect(page.getByRole('dialog').getByRole('textbox', { name: 'Standard cost' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel' }).click();
  // Create hides cost fields; they are sent as null.
  await page.getByRole('button', { name: 'New' }).click();
  await expect(page.getByRole('dialog').getByRole('textbox', { name: 'Standard cost' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('button', { name: 'Open FCL' }).click();
  await expect(page.getByText('Incomplete')).toBeVisible();
  await expect(page.getByText('Missing or invalid: VAT type')).toBeVisible();
  await expect(page.getByText('Cost figures are hidden for your account.')).toBeVisible();
  await page.getByRole('button', { name: 'Add document' }).click();
  await page.getByRole('textbox', { name: 'Document type' }).fill('33333333-3333-3333-3333-333333333333');
  await page.getByRole('textbox', { name: 'Applicable stage' }).fill('Execution');
  await page.getByRole('textbox', { name: 'Provided by' }).fill('Customer');
  await page.getByRole('button', { name: 'Add document' }).last().click();
  await expect(page.getByRole('cell', { name: 'BOL · Bill of lading' })).toBeVisible();
  expect(state.posts.find((p) => p.url === '/api/v1/master/services/sv-1/documents')?.body).toMatchObject({
    documentTypeId: '33333333-3333-3333-3333-333333333333',
    applicableStage: 'Execution',
    providedBy: 'Customer',
    isRequired: false,
    multiplicity: 'Single',
  });
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('services: with cost rights the edit form shows cost fields', async ({ page }) => {
  const state = await mockApi(page, {
    userCategory: 'Internal',
    mfa: 'none',
    permissions: [...base, 'master.service.view', 'master.service.manage', 'master.service.cost_view'],
  });
  state.masters.services = [{ ...service }];
  await signInReal(page);
  await page.goto('/data/services');
  await page.getByRole('button', { name: 'Edit FCL' }).click();
  await expect(page.getByRole('textbox', { name: 'Standard cost' })).toHaveValue('120.50');
});

test('service packages: create with components, revise as a new version', async ({ page }) => {
  const state = await mockApi(page, {
    userCategory: 'Internal',
    mfa: 'none',
    permissions: [
      ...base,
      'master.package.view',
      'master.package.manage',
      'master.service.view',
      'master.reference.view',
    ],
  });
  state.masters.services = [{ ...service }];
  state.masters.uoms = [{ id: 'u-1', code: 'CNTR', name: 'Container', isActive: true }];
  await signInReal(page);
  await page.goto('/data/service-packages');
  await expect(page.getByRole('heading', { level: 1, name: 'Service packages' })).toBeVisible();
  await page.getByRole('button', { name: 'New' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Code', exact: true }).fill('IMP-PKG');
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Import package');
  await dialog.getByRole('textbox', { name: 'Currency code' }).fill('AED');
  await pick(dialog.getByRole('combobox', { name: 'Pricing mode' }), 'SumOfComponents');
  await pick(dialog.getByRole('combobox', { name: 'Service' }), 'sv-1');
  await dialog.getByRole('textbox', { name: 'Default quantity' }).fill('2');
  await pick(dialog.getByRole('combobox', { name: 'UOM', exact: true }), 'CNTR');
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('cell', { name: 'IMP-PKG', exact: true })).toBeVisible();
  expect(state.posts.find((p) => p.url === '/api/v1/master/service-packages')?.body).toMatchObject({
    code: 'IMP-PKG',
    pricingMode: 'SumOfComponents',
    fixedPrice: null,
    components: [{ serviceId: 'sv-1', defaultQuantity: '2', uomCode: 'CNTR', isRequired: true }],
  });

  // The row's pencil opens the package straight in its edit form.
  await page.getByRole('button', { name: 'Edit IMP-PKG' }).click();
  await page.getByRole('textbox', { name: 'Revision reason' }).fill('Price review');
  await page.getByRole('button', { name: 'Save new version' }).click();
  await expect(page.getByText('Package saved as a new version')).toBeVisible();
  expect(state.posts.find((p) => p.url === '/api/v1/master/service-packages/pkg-1')?.body).toMatchObject({
    concurrencyStamp: 'pk-1',
    revisionReason: 'Price review',
    components: [{ serviceId: 'sv-1', uomCode: 'CNTR' }],
  });
});
