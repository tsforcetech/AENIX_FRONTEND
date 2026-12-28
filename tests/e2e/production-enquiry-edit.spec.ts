import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';

/**
 * ENQ-EDIT-1: one Edit screen, one Save — header changes (PUT /enquiries/{id}) and new services
 * (POST /enquiries/{id}/requirements, one per row, each with the latest stamp). Saved services are
 * listed read-only (no update/delete endpoint, API-ISS-027).
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const user = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    ...['config.view', 'enquiry.view', 'enquiry.manage'].map((s) => `commercial.${s}`),
    'master.customer.view',
    'master.service.view',
    'master.reference.view',
    'master.branch.view',
  ],
};

function seed(state: MockState) {
  state.masters.branches = [
    { id: 'br-1', code: 'DXB', name: 'Dubai', status: 'Active', isActive: true, concurrencyStamp: 'b' },
  ];
  state.masters.customers = [
    {
      id: 'cust-1',
      code: 'ACME',
      name: 'Acme Trading',
      status: 'Active',
      concurrencyStamp: 'c',
      contacts: [],
    },
  ];
  state.masters.services = [
    { id: 'svc-1', code: 'STOR', name: 'Storage', status: 'Active', concurrencyStamp: 's' },
    { id: 'svc-2', code: 'HAND', name: 'Handling', status: 'Active', concurrencyStamp: 's' },
    { id: 'svc-3', code: 'TRNS', name: 'Transport', status: 'Active', concurrencyStamp: 's' },
  ];
  state.masters.uoms = [{ id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true }];
  state.masters.enquiries = [
    {
      id: 'enq-1',
      enquiryNumber: 'ENQ-0001',
      enquiryDate: '2026-12-01',
      customerId: 'cust-1',
      customerCode: 'ACME',
      customerName: 'Acme Trading',
      isProspect: false,
      prospectName: null,
      companyName: null,
      sourceId: null,
      enquiryTypeId: null,
      pipelineId: null,
      currentStageId: null,
      currentStageName: null,
      currentStageType: null,
      probability: null,
      nextAction: null,
      nextFollowUpDate: null,
      lostReasonCode: null,
      convertedQuotationId: null,
      contactPerson: 'Rana Haddad',
      contactEmail: null,
      contactPhone: null,
      subject: 'Pallet storage',
      description: null,
      status: 'Open',
      requiredByDate: null,
      assignedUserId: 'u-9',
      branchId: 'br-1',
      concurrencyStamp: 'en-1',
      requirements: [
        {
          id: 'req-1',
          serviceId: 'svc-1',
          serviceCode: 'STOR',
          serviceName: 'Storage',
          requirementDescription: 'Ambient racks',
          estimatedQuantity: 40,
          unitOfMeasure: 'PLT',
          expectedDate: null,
        },
      ],
    },
  ];
}

async function start(page: Page) {
  const state = await mockApi(page, user);
  seed(state);
  await signInReal(page);
  return state;
}

async function addRow(page: Page, n: number, service: string, qty: string) {
  const form = page.getByRole('form', { name: 'Edit ENQ-0001' });
  if (n > 1) await form.getByRole('button', { name: 'Add new row' }).click();
  await pick(form.getByRole('combobox', { name: `Service line ${n}` }), service);
  await form.getByRole('textbox', { name: `Quantity line ${n}` }).fill(qty);
  await pick(form.getByRole('combobox', { name: `Unit line ${n}` }), 'PLT');
}

test('edit subject and add two services in one save: requests in order with chained stamps', async ({
  page,
}) => {
  const state = await start(page);
  await page.goto('/crm/enquiries/enq-1');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit ENQ-0001' })).toBeVisible();
  const form = page.getByRole('form', { name: 'Edit ENQ-0001' });

  // What cannot change is read-only with the reason; saved services are locked.
  await expect(form.getByRole('textbox', { name: 'Customer' })).toHaveValue('ACME · Acme Trading');
  await expect(form.getByText("Can't be changed after saving yet").first()).toBeVisible();
  const savedTable = form.getByRole('table', { name: 'Saved services' });
  await expect(savedTable).toContainText('STOR · Storage');
  await expect(form.getByText("Changing or removing saved services isn't available yet.")).toBeVisible();

  await form.getByRole('textbox', { name: 'Subject' }).fill('Pallet storage and handling');
  await addRow(page, 1, 'svc-2', '10');
  await addRow(page, 2, 'svc-3', '2');
  await expect((await axe(page).analyze()).violations).toEqual([]);

  const before = state.posts.length;
  await page.getByRole('button', { name: /^Save changes/ }).click();
  await expect(page.getByText('Enquiry saved')).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 1, name: /ENQ-0001 · Pallet storage and handling/ }),
  ).toBeVisible();

  const sent = state.posts.slice(before);
  expect(sent.map((p) => p.url)).toEqual([
    '/api/v1/commercial/enquiries/enq-1',
    '/api/v1/commercial/enquiries/enq-1/requirements?concurrencyStamp=en-1%2B',
    '/api/v1/commercial/enquiries/enq-1/requirements?concurrencyStamp=en-1%2B%2B',
  ]);
  expect(sent[0]!.body).toMatchObject({
    subject: 'Pallet storage and handling',
    contactPerson: 'Rana Haddad',
    assignedUserId: 'u-9',
    branchId: 'br-1',
    concurrencyStamp: 'en-1',
  });
  expect(sent[1]!.body).toMatchObject({
    serviceId: 'svc-2',
    estimatedQuantity: 10,
    concurrencyStamp: 'en-1+',
  });
  expect(sent[2]!.body).toMatchObject({
    serviceId: 'svc-3',
    estimatedQuantity: 2,
    concurrencyStamp: 'en-1++',
  });

  const detail = page.getByRole('table', { name: 'Services requested' });
  await expect(detail).toContainText('HAND · Handling');
  await expect(detail).toContainText('TRNS · Transport');
});

test('a failing service row stops the save and stays in the grid; the saved one is locked', async ({
  page,
}) => {
  const state = await start(page);
  state.enquiryRejectService = 'svc-3';
  await page.goto('/crm/enquiries/enq-1/edit');
  const form = page.getByRole('form', { name: 'Edit ENQ-0001' });
  await addRow(page, 1, 'svc-2', '10');
  await addRow(page, 2, 'svc-3', '2');

  const before = state.posts.length;
  await page.getByRole('button', { name: /^Save changes/ }).click();
  const alert = page.getByRole('alert').filter({ hasText: 'could not be saved' });
  await expect(alert).toContainText('1 service saved.');
  await expect(alert).toContainText('New service row 1 (TRNS · Transport) could not be saved');
  await expect(alert).toContainText('This service cannot be requested on this enquiry.');
  // Header unchanged: no PUT; the two rows were tried in order.
  expect(state.posts.slice(before).map((p) => p.url.split('?')[0])).toEqual([
    '/api/v1/commercial/enquiries/enq-1/requirements',
    '/api/v1/commercial/enquiries/enq-1/requirements',
  ]);
  await expect(page.getByRole('heading', { level: 1, name: 'Edit ENQ-0001' })).toBeVisible();
  await expect(form.getByRole('table', { name: 'Saved services' })).toContainText('HAND · Handling');
  await expect(form.getByRole('combobox', { name: 'Service line 1' })).toHaveValue(/Transport/);
  await expect(form.getByRole('combobox', { name: 'Service line 2' })).toHaveCount(0);
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // Fixing it (another service) and saving again sends only that row, with the latest stamp.
  state.enquiryRejectService = undefined;
  await page.getByRole('button', { name: /^Save changes/ }).click();
  await expect(page.getByText('Enquiry saved')).toBeVisible();
  expect(state.posts.at(-1)!.url).toBe(
    '/api/v1/commercial/enquiries/enq-1/requirements?concurrencyStamp=en-1%2B',
  );
  await expect(page.getByRole('table', { name: 'Services requested' })).toContainText('TRNS · Transport');
});
