import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';

/**
 * ENQ-FULL-1: one Edit screen, one Save — the whole enquiry (customer, source, pipeline, follow-up and
 * every service) goes in ONE PUT /enquiries/{id} with full requirement reconciliation (API-ISS-027
 * closed, AENIX 803bfd5). Delete enquiry / Draft quotation: DELETE …?concurrencyStamp=… (soft delete),
 * offered only with commercial.enquiry.delete / commercial.quotation.delete and where the status allows.
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const basePerms = [
  ...['config.view', 'enquiry.view', 'enquiry.manage', 'history.view', 'quotation.view'].map(
    (s) => `commercial.${s}`,
  ),
  'master.customer.view',
  'master.service.view',
  'master.reference.view',
  'master.branch.view',
];
const user = (extra: string[] = []) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [...basePerms, ...extra],
});
const DELETERS = ['commercial.enquiry.delete', 'commercial.quotation.delete'];

const enquiry = (over: Record<string, unknown> = {}) => ({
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
      transportMode: 'Road',
      remarks: 'Keep',
      estimatedQuantity: 40,
      unitOfMeasure: 'PLT',
      expectedDate: null,
    },
    {
      id: 'req-2',
      serviceId: 'svc-2',
      serviceCode: 'HAND',
      serviceName: 'Handling',
      requirementDescription: null,
      estimatedQuantity: 5,
      unitOfMeasure: 'PLT',
      expectedDate: null,
    },
  ],
  ...over,
});

const quote = (over: Record<string, unknown>) => ({
  quotationDate: '2026-12-02',
  customerId: 'cust-1',
  customerName: 'Acme Trading',
  enquiryId: null,
  currency: 'AED',
  validFrom: '2026-12-02',
  validUntil: '2027-01-01',
  paymentTermsDays: 30,
  currentRevisionNumber: 1,
  subtotalAmount: 0,
  contentFingerprint: 'f'.repeat(64),
  lines: [],
  ...over,
});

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
    { id: 'cust-2', code: 'GULF', name: 'Gulf Foods', status: 'Active', concurrencyStamp: 'c', contacts: [] },
  ];
  state.masters.services = [
    { id: 'svc-1', code: 'STOR', name: 'Storage', status: 'Active', concurrencyStamp: 's' },
    { id: 'svc-2', code: 'HAND', name: 'Handling', status: 'Active', concurrencyStamp: 's' },
    { id: 'svc-3', code: 'TRNS', name: 'Transport', status: 'Active', concurrencyStamp: 's' },
  ];
  state.masters.uoms = [{ id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true }];
  state.masters['enquiry-sources'] = [
    { id: 'src-1', code: 'WEB', name: 'Website', isActive: true, concurrencyStamp: 'x' },
  ];
  state.masters['enquiry-pipelines'] = [
    {
      pipeline: {
        id: 'pipe-1',
        code: 'SALES',
        name: 'Sales',
        isDefault: true,
        isActive: true,
        concurrencyStamp: 'p',
      },
      stages: [
        {
          id: 'st-1',
          pipelineId: 'pipe-1',
          stageCode: 'NEW',
          stageName: 'New lead',
          displayOrder: 1,
          probability: 10,
          stageType: 'Open',
          isActive: true,
        },
      ],
    },
  ];
  state.masters.enquiries = [
    enquiry(),
    enquiry({
      id: 'enq-2',
      enquiryNumber: 'ENQ-0002',
      subject: 'Converted one',
      status: 'Quoted',
      convertedQuotationId: 'qt-1',
      concurrencyStamp: 'en-2',
    }),
    enquiry({
      id: 'enq-3',
      enquiryNumber: 'ENQ-0003',
      subject: 'Has a draft quote',
      concurrencyStamp: 'en-3',
    }),
  ];
  state.masters.quotations = [
    quote({
      id: 'qt-1',
      quotationNumber: 'QT-0001',
      enquiryId: 'enq-2',
      status: 'Submitted',
      concurrencyStamp: 'q1',
    }),
    quote({
      id: 'qt-2',
      quotationNumber: 'QT-0002',
      enquiryId: 'enq-3',
      status: 'Draft',
      concurrencyStamp: 'q2',
    }),
  ];
}

async function start(page: Page, extra: string[] = DELETERS) {
  const state = await mockApi(page, user(extra));
  seed(state);
  await signInReal(page);
  return state;
}

test('full edit: customer, source, pipeline and services change in ONE PUT', async ({ page }) => {
  const state = await start(page);
  await page.goto('/crm/enquiries/enq-1');
  // One way to change services: the old Add service button and disabled row pencils are gone.
  await expect(page.getByRole('button', { name: 'Add service' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Edit line/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit ENQ-0001' })).toBeVisible();
  const form = page.getByRole('form', { name: 'Edit ENQ-0001' });

  // Saved services are editable rows in the grid.
  await expect(form.getByRole('textbox', { name: 'Quantity line 1' })).toHaveValue('40');
  await expect(form.getByRole('textbox', { name: 'Quantity line 2' })).toHaveValue('5');

  await pick(form.getByRole('combobox', { name: /^Customer/ }), 'cust-2');
  await form.getByRole('textbox', { name: 'Subject' }).fill('Pallet storage and transport');
  await pick(form.getByLabel('Pipeline'), 'pipe-1');
  await form.getByRole('textbox', { name: 'Quantity line 1' }).fill('45');
  await form.getByRole('button', { name: 'Remove line 2' }).click();
  await form.getByRole('button', { name: 'Add new row' }).click();
  await pick(form.getByRole('combobox', { name: 'Service line 2' }), 'svc-3');
  await form.getByRole('textbox', { name: 'Quantity line 2' }).fill('2');
  await pick(form.getByRole('combobox', { name: 'Unit line 2' }), 'PLT');
  await form.getByRole('textbox', { name: 'Next action' }).fill('Send rates');
  await form.getByRole('button', { name: 'Show more details' }).click();
  await pick(form.getByLabel('Source'), 'src-1');
  await expect((await axe(page).analyze()).violations).toEqual([]);

  const before = state.posts.length;
  await page.getByRole('button', { name: /^Save changes/ }).click();
  await expect(page.getByText('Enquiry saved')).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 1, name: /ENQ-0001 · Pallet storage and transport/ }),
  ).toBeVisible();

  const sent = state.posts.slice(before);
  expect(sent).toHaveLength(1);
  expect(sent[0]!.url).toBe('/api/v1/commercial/enquiries/enq-1');
  expect(sent[0]!.body).toMatchObject({
    subject: 'Pallet storage and transport',
    customerId: 'cust-2',
    isProspect: false,
    sourceId: 'src-1',
    pipelineId: 'pipe-1',
    nextAction: 'Send rates',
    assignedUserId: 'u-9',
    branchId: 'br-1',
    concurrencyStamp: 'en-1',
  });
  const reqs = (sent[0]!.body as Record<string, unknown>).requirements as Record<string, unknown>[];
  expect(reqs).toHaveLength(2);
  expect(reqs[0]).toMatchObject({
    id: 'req-1',
    serviceId: 'svc-1',
    estimatedQuantity: 45,
    transportMode: 'Road',
    remarks: 'Keep',
  });
  expect(reqs[1]).toMatchObject({ id: null, serviceId: 'svc-3', estimatedQuantity: 2, unitOfMeasure: 'PLT' });
  expect(reqs.some((r) => r.id === 'req-2')).toBe(false);

  // The detail shows the new customer, the stage the pipeline started at, and the reconciled services.
  await expect(page.getByText('Gulf Foods').first()).toBeVisible();
  await expect(page.getByText('New lead').first()).toBeVisible();
  const detail = page.getByRole('table', { name: 'Services requested' });
  await expect(detail).toContainText('STOR · Storage');
  await expect(detail).toContainText('45 PLT');
  await expect(detail).toContainText('TRNS · Transport');
  await expect(detail).not.toContainText('HAND · Handling');
});

test('a refused save shows the server reason and keeps every edit', async ({ page }) => {
  const state = await start(page);
  state.enquiryRejectService = 'svc-3';
  await page.goto('/crm/enquiries/enq-1/edit');
  const form = page.getByRole('form', { name: 'Edit ENQ-0001' });
  await form.getByRole('textbox', { name: 'Subject' }).fill('Changed subject');
  await form.getByRole('button', { name: 'Add new row' }).click();
  await pick(form.getByRole('combobox', { name: 'Service line 3' }), 'svc-3');
  await pick(form.getByRole('combobox', { name: 'Unit line 3' }), 'PLT');

  await page.getByRole('button', { name: /^Save changes/ }).click();
  const alert = page.getByRole('alert').filter({ hasText: 'Nothing was saved' });
  await expect(alert).toContainText('This service cannot be requested on this enquiry.');
  await expect(page.getByRole('heading', { level: 1, name: 'Edit ENQ-0001' })).toBeVisible();
  await expect(form.getByRole('textbox', { name: 'Subject' })).toHaveValue('Changed subject');
  await expect(form.getByRole('combobox', { name: 'Service line 3' })).toHaveValue(/Transport/);
  // Atomic: nothing changed on the server.
  expect(state.masters.enquiries![0]!.subject).toBe('Pallet storage');
  await expect((await axe(page).analyze()).violations).toEqual([]);

  state.enquiryRejectService = undefined;
  await page.getByRole('button', { name: /^Save changes/ }).click();
  await expect(page.getByText('Enquiry saved')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Services requested' })).toContainText('TRNS · Transport');
});

test('the pipeline is read-only once the enquiry has moved stage', async ({ page }) => {
  const state = await start(page);
  Object.assign(state.masters.enquiries![0]!, {
    pipelineId: 'pipe-1',
    currentStageId: 'st-1',
    currentStageName: 'New lead',
  });
  state.masters['enq-moves'] = [{ id: 'mv-1', enquiryId: 'enq-1', toStageId: 'st-1' }];
  await page.goto('/crm/enquiries/enq-1/edit');
  const form = page.getByRole('form', { name: 'Edit ENQ-0001' });
  await expect(form.getByText("Can't be changed after the enquiry has moved stage.")).toBeVisible();
  await expect(form.getByRole('textbox', { name: 'Pipeline' })).toHaveAttribute('readonly', '');
});

test('delete an enquiry from the list and from the detail page', async ({ page }) => {
  const state = await start(page);
  await page.goto('/crm/enquiries');
  const table = page.getByRole('table', { name: 'Enquiries' });
  // Converted enquiry: no bin.
  await expect(table.getByRole('button', { name: 'Delete ENQ-0002' })).toHaveCount(0);
  await table.getByRole('button', { name: 'Delete ENQ-0001' }).click();
  const dlg = page.getByRole('dialog', { name: 'Delete ENQ-0001?' });
  await expect(dlg).toContainText('It will be removed from all lists.');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('ENQ-0001 deleted')).toBeVisible();
  expect(state.posts.at(-1)!.url).toBe('/api/v1/commercial/enquiries/enq-1?concurrencyStamp=en-1');
  await expect(table.getByRole('link', { name: 'ENQ-0001', exact: true })).toHaveCount(0);

  // From the detail page: a draft quotation is linked, so the server refuses and says why.
  await page.goto('/crm/enquiries/enq-3');
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete enquiry' }).click();
  const d2 = page.getByRole('dialog', { name: 'Delete ENQ-0003?' });
  await d2.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(d2).toContainText('Cannot delete enquiry: it is linked to quotation QT-0002.');
  await d2.getByRole('button', { name: 'Keep it' }).click();

  // Delete the draft quotation first (detail page More actions), then the enquiry goes.
  await page.goto('/crm/quotations/qt-2');
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete quotation' }).click();
  await page
    .getByRole('dialog', { name: 'Delete QT-0002?' })
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expect(page.getByText('QT-0002 deleted')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Quotations' })).toBeVisible();
  expect(state.posts.at(-1)!.url).toBe('/api/v1/commercial/quotations/qt-2?concurrencyStamp=q2');

  await page.goto('/crm/enquiries/enq-3');
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete enquiry' }).click();
  await page
    .getByRole('dialog', { name: 'Delete ENQ-0003?' })
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expect(page.getByText('ENQ-0003 deleted')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Enquiries' })).toBeVisible();
  await expect(
    page.getByRole('table', { name: 'Enquiries' }).getByRole('link', { name: 'ENQ-0003', exact: true }),
  ).toHaveCount(0);
});

test('a converted enquiry offers no Delete; only Draft quotations can be deleted', async ({ page }) => {
  const state = await start(page);
  await page.goto('/crm/enquiries/enq-2');
  await page.getByRole('button', { name: 'More actions' }).click();
  await expect(page.getByRole('menuitem', { name: 'Delete enquiry' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  state.masters.quotations!.push(
    quote({ id: 'qt-3', quotationNumber: 'QT-0003', status: 'Draft', concurrencyStamp: 'q3' }),
  );
  await page.goto('/crm/quotations');
  const table = page.getByRole('table', { name: 'Quotations' });
  await expect(table.getByRole('link', { name: 'QT-0003', exact: true })).toBeVisible();
  await expect(table.getByRole('button', { name: 'Delete QT-0001' })).toHaveCount(0);
  await table.getByRole('button', { name: 'Delete QT-0003' }).click();
  await page
    .getByRole('dialog', { name: 'Delete QT-0003?' })
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expect(page.getByText('QT-0003 deleted')).toBeVisible();
  await expect(table.getByRole('link', { name: 'QT-0003', exact: true })).toHaveCount(0);
});

test('no Delete without the delete permissions', async ({ page }) => {
  await start(page, []);
  await page.goto('/crm/enquiries');
  await expect(
    page.getByRole('table', { name: 'Enquiries' }).getByRole('link', { name: 'ENQ-0001', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /^Delete ENQ-/ })).toHaveCount(0);
  await page.goto('/crm/enquiries/enq-1');
  await page.getByRole('button', { name: 'More actions' }).click();
  await expect(page.getByRole('menuitem', { name: 'Delete enquiry' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/crm/quotations');
  await expect(
    page.getByRole('table', { name: 'Quotations' }).getByRole('link', { name: 'QT-0002', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /^Delete QT-/ })).toHaveCount(0);
});
