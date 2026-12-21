import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { seedTemplates } from './proposal-seed';

/** QUICK-QUOTE: customer → type → volume → save → print, on one screen. Also the enquiry board. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const C = (s: string) => `commercial.${s}`;

function seedQuote(state: MockState) {
  state.masters.customers = [
    {
      id: 'cust-1',
      code: 'C001',
      name: 'Sample Foods',
      status: 'Active',
      concurrencyStamp: 'c',
      contacts: [],
      addresses: [],
    },
  ];
  const svc = (id: string, code: string, name: string, uomCode = 'PLT') => ({
    id,
    code,
    name,
    status: 'Active',
    uomCode,
    concurrencyStamp: 's',
  });
  state.masters.services = [
    svc('svc-cs', 'CHL', 'Chiller storage'),
    svc('svc-in', 'HIN', 'Inbound handling'),
    svc('svc-out', 'HOUT', 'Outbound handling'),
    svc('svc-dep', 'DEP', 'Security deposit', 'UNIT'),
  ];
  state.masters.uoms = [
    { id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true },
    { id: 'u-2', code: 'UNIT', name: 'Unit', isActive: true },
  ];
  state.masters.warehouses = [{ id: 'wh-1', code: 'WH1', name: 'Main warehouse', status: 'Active' }];
  seedTemplates(state);
}

test('quick quote: customer, Chiller storage, 20 pallets, 6 months — saved in one go, then print', async ({
  page,
}) => {
  const state = await mockApi(page, {
    userCategory: 'Internal',
    mfa: 'none',
    permissions: [
      ...['quotation.view', 'quotation.manage', 'quotation.submit', 'quotation.manual_price'].map(C),
      'master.customer.view',
      'master.service.view',
      'master.reference.view',
      'master.warehouse.view',
      'documents.generate',
      'documents.preview',
      'commercial.config.view',
    ],
  });
  await page.clock.setFixedTime(new Date(2026, 11, 17, 10, 0, 0));
  seedQuote(state);
  await signInReal(page);

  // Reached from the quotations list.
  await page.goto('/crm/quotations');
  // One menu entry (Quotations); Quick quote is the button on the list, not a second menu item.
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Quick quote' }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Quick quote' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Quick quote' })).toBeVisible();
  const form = page.getByRole('form', { name: 'Quick quote' });

  // Saving with nothing chosen says what is missing.
  await form.getByRole('button', { name: 'Save quotation' }).click();
  await expect(page.locator('[data-error-summary]')).toContainText('Choose the customer.');

  await pick(form.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
  const type = form.getByRole('group', { name: 'Quotation type' });
  await expect(type.getByRole('button', { name: 'Chiller storage' })).toBeEnabled();
  // Inactive templates are not offered.
  await expect(type.getByRole('button', { name: 'Retired template' })).toHaveCount(0);
  await type.getByRole('button', { name: 'Chiller storage' }).click();
  await expect(type.getByRole('button', { name: 'Chiller storage' })).toHaveAttribute('aria-pressed', 'true');
  await expect(form.getByRole('textbox', { name: 'Description line 1' })).toHaveValue('Chiller storage');
  await expect(form.getByRole('textbox', { name: 'Price line 1', exact: true })).toHaveValue('12.5');

  await form.getByRole('textbox', { name: /^Volume/ }).fill('20');
  await expect(form.getByRole('textbox', { name: 'Quantity line 1' })).toHaveValue('20');
  await form.getByRole('group', { name: 'Storage period' }).getByRole('button', { name: '6 months' }).click();
  // 12.5 × 20 pallets × 30 days.
  await expect(page.getByText(/Storage ≈ .*7,500\.00.* \/ month/)).toBeVisible();
  await expect(page.getByText(/valid until 2027-01-01/)).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  await form.getByRole('button', { name: 'Save quotation' }).click();
  await expect(page.getByRole('heading', { name: /^Quotation QT-.* saved$/ })).toBeVisible();
  const body = state.posts.find((x) => x.url === '/api/v1/commercial/quotations')!.body as Record<
    string,
    unknown
  >;
  expect(body).toMatchObject({ customerId: 'cust-1', validFrom: '2026-12-17', validUntil: '2027-01-01' });
  expect(body.lines).toMatchObject([
    { serviceId: 'svc-cs', quantity: 20, unitSellingPrice: 12.5, remarks: 'Per pallet per day occupied' },
    { serviceId: 'svc-in' },
    { serviceId: 'svc-out' },
    { serviceId: 'svc-dep' },
  ]);
  // BE-199: the proposal goes in proposalDetails, with the template's clauses and the line charge kinds.
  expect(body).toMatchObject({
    templateId: 'tpl-cs',
    remarks: null,
    proposalDetails: {
      estimatedVolume: 20,
      estimatedVolumeUnit: 'Pallets',
      expectedDuration: '6 months',
      storageCondition: 'Chiller +7 °C',
    },
  });
  expect(body.commercialTermClauses).toEqual(
    expect.arrayContaining([expect.objectContaining({ title: 'Insurance' })]),
  );
  expect(body.lines).toMatchObject([
    { chargeKind: 'Recurring', rateDisplayText: 'per pallet / day' },
    { chargeKind: 'OneTime' },
    { chargeKind: 'OneTime' },
    { chargeKind: 'RefundableDeposit' },
  ]);
  // The template line whose service is not in the customer's services is not invented.
  expect(body.lines).toHaveLength(4);
  await expect(page.getByRole('button', { name: /Print \/ PDF/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open quotation' })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'New quick quote' }).click();
  await expect(page.getByRole('form', { name: 'Quick quote' })).toBeVisible();
});

test('enquiry board: pipelines as tabs, drag a card to the next stage, one click opens the enquiry', async ({
  page,
}) => {
  const state = await mockApi(page, {
    userCategory: 'Internal',
    mfa: 'none',
    permissions: [
      'enquiry.view',
      'enquiry.manage',
      'enquiry.pipeline_move',
      'config.view',
      'history.view',
    ].map(C),
  });
  const stage = (pid: string, id: string, stageName: string, displayOrder: number, stageType = 'Open') => ({
    id,
    pipelineId: pid,
    stageCode: id.toUpperCase(),
    stageName,
    stageType,
    displayOrder,
    probability: displayOrder * 20,
    isActive: true,
  });
  const pipe = (id: string, name: string, isDefault: boolean) => ({
    pipeline: {
      id,
      code: id.toUpperCase(),
      name,
      divisionId: null,
      isDefault,
      isActive: true,
      concurrencyStamp: 'p',
    },
    stages: [
      stage(id, `${id}-new`, 'New enquiry', 1),
      stage(id, `${id}-qual`, 'Qualified', 2),
      stage(id, `${id}-lost`, 'Lost', 3, 'Lost'),
    ],
  });
  state.masters['enquiry-pipelines'] = [
    pipe('pl-wh', 'Warehousing', true),
    pipe('pl-tr', 'Transport', false),
  ];
  const enq = (id: string, n: string, pid: string, st: string, subject: string) => ({
    id,
    enquiryNumber: n,
    subject,
    pipelineId: pid,
    currentStageId: st,
    currentStageName: 'New enquiry',
    customerName: 'Sample Foods',
    status: 'Open',
    enquiryDate: '2026-12-10',
    concurrencyStamp: 'en-1',
    requirements: [],
  });
  state.masters.enquiries = [
    enq('enq-1', 'ENQ-0001', 'pl-wh', 'pl-wh-new', 'Pharma storage'),
    enq('enq-2', 'ENQ-0002', 'pl-tr', 'pl-tr-new', 'Weekly FTL'),
  ];
  await signInReal(page);
  await page.goto('/crm/enquiries');
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Stage board' }).click();

  // The default pipeline opens straight away; every pipeline is a tab on top.
  const tabs = page.getByRole('group', { name: 'Pipeline' });
  await expect(tabs.getByRole('button', { name: /Warehousing/ })).toHaveAttribute('aria-pressed', 'true');
  const qual = page.getByRole('region', { name: 'Qualified stage' });
  const fresh = page.getByRole('region', { name: 'New enquiry stage' });
  await expect(fresh.getByText('Pharma storage')).toBeVisible();
  await expect(page.getByText('Weekly FTL')).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);

  // Drag to Qualified: moved at once, no form.
  await fresh.getByRole('listitem').filter({ hasText: 'ENQ-0001' }).dragTo(qual);
  await expect(qual.getByText('Pharma storage')).toBeVisible();
  expect(state.posts.find((x) => x.url.endsWith('/enq-1/stage-transition'))?.body).toMatchObject({
    targetStageId: 'pl-wh-qual',
    concurrencyStamp: 'en-1',
  });

  // Other pipeline in one click.
  await tabs.getByRole('button', { name: 'Transport' }).click();
  await expect(page.getByText('Weekly FTL')).toBeVisible();

  // One click on the card opens the enquiry.
  await page.getByRole('link', { name: 'ENQ-0002' }).click();
  await expect(page).toHaveURL(/\/crm\/enquiries\/enq-2$/);
});
