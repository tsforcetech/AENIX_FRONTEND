import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { openMenu } from './helpers';

/** FE-INT-04-A: pipelines, enquiries and quotations against a simulated AENIX API. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const C = (s: string) => `commercial.${s}`;
const seller = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    ...[
      'config.view',
      'config.manage',
      'enquiry.view',
      'enquiry.manage',
      'enquiry.pipeline_move',
      'history.view',
      'quotation.view',
      'quotation.manage',
      'quotation.submit',
      'quotation.approve',
      'quotation.accept',
      'quotation.manual_price',
      'quotation.revise',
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
      contacts: [],
      addresses: [],
    },
  ];
  state.masters.services = [
    { id: 'svc-1', code: 'STOR', name: 'Storage', status: 'Active', concurrencyStamp: 's' },
    { id: 'svc-2', code: 'HNDL', name: 'Handling', status: 'Active', concurrencyStamp: 's' },
  ];
  // The customer has no agreed rate for handling (BE-153: its price is typed directly).
  state.noAgreedRate = ['svc-2'];
  state.masters.uoms = [{ id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true }];
}

test('commercial: build a pipeline, log an enquiry, move it, follow up and convert it to a quotation', async ({
  page,
}) => {
  const state = await mockApi(page, seller);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  await signInReal(page);
  // Enquiry pipelines are configuration: they live in Settings (UX-002-A).
  await page.goto('/home');
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('main').getByRole('link', { name: 'Enquiry pipelines' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Enquiry pipelines' })).toBeVisible();
  await page.getByRole('button', { name: 'New pipeline' }).first().click();
  const pd = page.getByRole('dialog');
  await pd.getByRole('textbox', { name: 'Code', exact: true }).fill('sales');
  await pd.getByRole('textbox', { name: 'Name', exact: true }).fill('Sales pipeline');
  await expect(pd.getByRole('textbox', { name: 'Stage name line 4' })).toHaveValue('Lost');
  await pd.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByText('Pipeline created')).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    code: 'sales',
    isDefault: false,
    stages: [
      { stageCode: 'NEW', stageType: 'Open', displayOrder: 1, probability: 10 },
      { stageCode: 'QUAL' },
      { stageCode: 'WON', stageType: 'Won', probability: 100 },
      { stageCode: 'LOST', stageType: 'Lost' },
    ],
  });
  await expect(
    page.getByRole('table', { name: 'Enquiry pipelines' }).getByText('Qualified · 40%'),
  ).toBeVisible();

  await openMenu(page, 'Sales');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Enquiries' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Enquiries' })).toBeVisible();
  await page.getByRole('button', { name: 'New enquiry' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'New enquiry' })).toBeVisible();
  const ed = page.getByRole('main');
  await ed.getByRole('button', { name: 'Save enquiry' }).click();
  await expect(page.locator('[data-error-summary]')).toContainText(
    'Choose the customer, or switch to “New prospect”.',
  );
  await pick(ed.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
  await ed.getByRole('textbox', { name: 'Subject' }).fill('Pallet storage for Q1');
  await pick(ed.getByLabel('Pipeline'), 'enquiry-pipelines-1');
  await pick(ed.getByLabel('Service line 1'), 'svc-1');
  await ed.getByRole('textbox', { name: 'Quantity line 1' }).fill('40');
  await pick(ed.getByLabel('Unit line 1'), 'PLT');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await ed.getByRole('button', { name: 'Save enquiry' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'ENQ-261209-143005 · Pallet storage for Q1' }),
  ).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    enquiryNumber: 'ENQ-261209-143005',
    customerId: 'cust-1',
    isProspect: false,
    pipelineId: 'enquiry-pipelines-1',
    requirements: [{ serviceId: 'svc-1', estimatedQuantity: 40, unitOfMeasure: 'PLT', transportMode: null }],
  });

  // Lost needs a reason; then move to Qualified instead.
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Move stage' }).click();
  const md = page.getByRole('dialog');
  // Short action forms are small centred popups, not side drawers.
  await expect(md).toBeVisible();
  await expect(md).not.toHaveAttribute('data-drawer', '');
  await pick(md.getByLabel('New stage'), 'stage-1-4');
  await md.getByRole('button', { name: 'Move', exact: true }).click();
  await expect(md.getByText('Choose why it was lost.')).toBeVisible();
  await pick(md.getByLabel('New stage'), 'stage-1-2');
  await md.getByRole('textbox', { name: 'Notes' }).fill('Budget confirmed');
  await md.getByRole('button', { name: 'Move', exact: true }).click();
  await expect(page.getByText('Moved to Qualified')).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    targetStageId: 'stage-1-2',
    lostReasonCode: null,
    concurrencyStamp: 'en-1',
  });
  await expect(page.getByRole('table', { name: 'Stage history' }).getByText('New → Qualified')).toBeVisible();

  await page.getByRole('button', { name: 'Schedule follow-up' }).click();
  const sd = page.getByRole('dialog');
  await expect(sd).toBeVisible();
  await expect(sd).not.toHaveAttribute('data-drawer', '');
  await sd.getByRole('textbox', { name: 'Notes' }).fill('Call about rates');
  await sd.getByLabel('Next due date').fill('2026-12-12');
  await sd.getByRole('button', { name: 'Schedule' }).click();
  await expect(page.getByText('Follow-up scheduled')).toBeVisible();
  await page
    .getByRole('table', { name: 'Activities' })
    .getByRole('button', { name: 'Complete Follow Up' })
    .click();
  const cd = page.getByRole('dialog');
  await cd.getByRole('textbox', { name: 'Outcome' }).fill('Wants a quote');
  await cd.getByRole('button', { name: 'Complete' }).click();
  await expect(page.getByText('Activity completed')).toBeVisible();
  expect(state.posts.at(-1)!.url).toContain('/activities/act-1/complete');

  await page.getByRole('button', { name: 'Convert to quotation' }).click();
  const qd = page.getByRole('dialog');
  await qd.getByRole('button', { name: 'Create quotation' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation QT-261209-143005' })).toBeVisible();
  const conv = state.posts.at(-1)!.body as Record<string, unknown>;
  expect(conv).toMatchObject({
    quotationNumber: 'QT-261209-143005',
    createNewAlternative: false,
    concurrencyStamp: 'en-1+',
  });
  expect(String(conv.idempotencyKey)).toMatch(/.{8,}/);
  await expect(page.getByText('1 unpriced')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Submit' })).toBeDisabled();
});

test('commercial: price lines from the agreed rate and by hand, submit, approve, accept and preview', async ({
  page,
}) => {
  const state = await mockApi(page, seller);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  await signInReal(page);
  await page.goto('/crm/quotations');
  await page.getByRole('button', { name: 'New quotation' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'New quotation' })).toBeVisible();
  await pick(page.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
  await expect(page.getByText('Acme Trading · ACME')).toBeVisible();
  await page.getByRole('button', { name: 'Valid for 30 days' }).click();

  // Line 1: the customer's agreed rate is found as soon as service, unit and quantity are in.
  await pick(page.getByRole('combobox', { name: 'Service line 1' }), 'svc-1');
  await expect(page.getByRole('textbox', { name: 'Description line 1' })).toHaveValue('Storage');
  await page.getByRole('textbox', { name: 'Quantity line 1' }).fill('40');
  await pick(page.getByRole('combobox', { name: 'Unit line 1' }), 'PLT');
  await page.getByRole('textbox', { name: 'Description line 1' }).fill('Pallet storage per month');
  await expect(page.getByRole('cell', { name: '500.00', exact: true })).toBeVisible();
  const lookup = state.posts.filter((x) => x.url.endsWith('/select-rate')).at(-1)!;
  expect(lookup.body).toMatchObject({
    customerId: 'cust-1',
    serviceId: 'svc-1',
    unitOfMeasure: 'PLT',
    quantity: 40,
  });

  // Line 2: the agreed rate is fixed (BE-153); with no agreed rate the price is typed directly.
  await expect(page.getByRole('textbox', { name: 'Price line 1' })).toHaveAttribute('readonly', '');
  await page.getByRole('button', { name: 'Add new row' }).click();
  await pick(page.getByRole('combobox', { name: 'Service line 2' }), 'svc-2');
  await pick(page.getByRole('combobox', { name: 'Unit line 2' }), 'PLT');
  await page.getByRole('textbox', { name: 'Description line 2' }).fill('Handling in');
  await expect(page.getByText('No agreed rate — type the price for this quotation.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Price line 2' }).fill('80');
  await expect(page.getByText('AED 580.00').first()).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Save and submit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation QT-261209-143005' })).toBeVisible();
  await expect(page.getByText('Quotation submitted for approval')).toBeVisible();
  const created = state.posts.find((x) => x.url === '/api/v1/commercial/quotations')!;
  expect(created.body).toMatchObject({
    quotationNumber: 'QT-261209-143005',
    customerId: 'cust-1',
    currency: 'AED',
    lines: [
      {
        serviceId: 'svc-1',
        description: 'Pallet storage per month',
        quantity: 40,
        unitOfMeasure: 'PLT',
        currency: 'AED',
        unitSellingPrice: 12.5,
        rateSourceType: 'SellingNegotiated',
        rateCardId: 'rc-1',
        rateLineId: 'rl-1',
        rateVersion: 2,
        isUnpriced: false,
      },
      {
        description: 'Handling in',
        quantity: 1,
        unitSellingPrice: 80,
        rateSourceType: 'Manual',
        manualPriceReason: 'Price entered by hand',
      },
    ],
  });
  expect(state.posts.at(-1)!.url).toContain('/qt-1/submit?concurrencyStamp=qs-1');

  await page.getByRole('button', { name: 'Approve / reject' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Record decision' }).click();
  await expect(page.getByText('Decision recorded')).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    decision: 'Approved',
    contentFingerprint: 'f'.repeat(64),
  });

  await page.getByRole('button', { name: 'Record acceptance' }).click();
  const ad = page.getByRole('dialog');
  await ad.getByRole('textbox', { name: 'Acceptance evidence' }).fill('Signed copy, email 9 Dec');
  await ad.getByRole('button', { name: 'Record acceptance' }).click();
  await expect(page.getByText('Acceptance recorded')).toBeVisible();
  await expect(page.getByText('Accepted').first()).toBeVisible();

  await page.getByRole('tab', { name: 'Preview' }).click();
  await expect(page.getByText('VAT is calculated on the tax invoice (FIN-001).')).toBeVisible();
  await expect(page.getByText('Subtotal AED 580.00')).toBeVisible();
});

test('commercial: setup lists use the generic engine; without permissions the menu hides commercial', async ({
  page,
}) => {
  const state = await mockApi(page, seller);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  state.masters['payment-terms'] = [
    {
      id: 'pt-1',
      code: 'N30',
      name: '30 days',
      dueDateBasis: 'InvoiceDate',
      creditDays: 30,
      advancePercent: 0,
      isActive: true,
      concurrencyStamp: 'p',
    },
  ];
  await signInReal(page);
  await page.goto('/data/payment-terms');
  await expect(page.getByRole('heading', { level: 1, name: 'Payment terms' })).toBeVisible();
  await expect(page.getByText('30 days')).toBeVisible();

  const page2 = await page.context().newPage();
  await mockApi(page2, { userCategory: 'Internal', mfa: 'none', permissions: ['master.customer.view'] });
  await signInReal(page2);
  await page2.goto('/home');
  const nav = page2.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Enquiries' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Quotations' })).toHaveCount(0);
  await page2.goto('/crm/quotations');
  await expect(page2.getByText(/Access denied|You do not have permission/).first()).toBeVisible();
});
