import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { openMenu } from './helpers';

/** FE-INT-04-C: customer contracts (OP004) and projects (OP005) against a simulated AENIX API. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const C = (s: string) => `commercial.${s}`;
const manager = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    ...[
      'quotation.view',
      'quotation.manual_price',
      'contract.view',
      'contract.manage',
      'contract.activate',
      'contract.terminate',
      'contract.amend',
      'contract.amend_approve',
      'contract.renew',
      'contract.document_manage',
      'contract.document_verify',
      'history.view',
      'project.view',
      'project.manage',
      'project.lifecycle',
      'config.view',
    ].map(C),
    'document.config.view',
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
  ];
  state.masters.uoms = [{ id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true }];
  state.masters['contract-amendment-types'] = [
    { id: 'cat-1', code: 'RATE', name: 'Rate change', isActive: true, concurrencyStamp: 'a' },
  ];
  state.masters['document-types'] = [
    { id: 'dt-1', code: 'SIGNED', name: 'Signed contract', isActive: true, concurrencyStamp: 'd' },
  ];
}

test('contracts: create, price a service, activate, amend the price, add and verify a document', async ({
  page,
}) => {
  const state = await mockApi(page, manager);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await openMenu(page, 'Sales');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Contracts' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Customer contracts' })).toBeVisible();
  await page.getByRole('button', { name: 'New contract' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'New contract' })).toBeVisible();
  const nd = page.getByRole('main');
  await nd.getByRole('textbox', { name: 'Contract name' }).fill('Storage 2027');
  await pick(nd.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
  await nd.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Contract CT-261209-143005' })).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    contractNumber: 'CT-261209-143005',
    contractName: 'Storage 2027',
    customerId: 'cust-1',
    currency: 'AED',
    sourceQuotationId: null,
    lines: null,
  });

  await page.getByRole('button', { name: 'Add line' }).click();
  const ld = page.getByRole('dialog');
  await expect(ld.getByRole('radio', { name: 'Price later' })).toHaveCount(0);
  await pick(ld.getByLabel('Service'), 'svc-1');
  await ld.getByRole('textbox', { name: 'Quantity' }).fill('100');
  await pick(ld.getByLabel('Unit'), 'PLT');
  await ld.getByRole('textbox', { name: 'Description' }).fill('Pallet storage per month');
  await ld.getByRole('button', { name: 'Find rate' }).click();
  await expect(ld.getByText('Rate found')).toBeVisible();
  await ld.getByRole('button', { name: 'Add line' }).click();
  await expect(page.getByText('Line added')).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    serviceId: 'svc-1',
    agreedUnitSellingPrice: 12.5,
    estimatedQuantity: 100,
    sourceRateType: 'SellingNegotiated',
    sourceRateCardId: 'rc-1',
    concurrencyStamp: 'cs-1',
  });

  await page.getByRole('button', { name: 'Change status' }).click();
  const sd = page.getByRole('dialog');
  await sd.getByRole('button', { name: 'Change status' }).click();
  await expect(page.getByText('Status changed')).toBeVisible();
  expect(state.posts.at(-1)!).toMatchObject({
    url: '/api/v1/commercial/contracts/con-1/status',
    body: { targetStatus: 'Active', concurrencyStamp: 'cs-1+' },
  });
  await expect(page.getByRole('button', { name: 'Add line' })).toHaveCount(0);

  await page.getByRole('button', { name: 'New amendment' }).first().click();
  const ad = page.getByRole('dialog');
  await pick(ad.getByRole('combobox', { name: /^Amendment type/ }), 'cat-1');
  await pick(ad.getByLabel(/^Service/), 'cl-1');
  await ad.getByRole('textbox', { name: /^New price/ }).fill('14');
  await ad.getByRole('textbox', { name: /^Reason/ }).fill('Annual index');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await ad.getByRole('button', { name: 'Save amendment' }).click();
  await expect(page.getByText('Amendment saved as draft')).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    amendmentNumber: 'CTA-261209-143005',
    amendmentTypeId: 'cat-1',
    affectedScope: 'Rate: Pallet storage per month',
    previousValueJson: '{"serviceId":"svc-1","agreedUnitSellingPrice":12.5}',
    proposedValueJson:
      '{"serviceId":"svc-1","agreedUnitSellingPrice":14,"currency":"AED","unitOfMeasure":"PLT"}',
    reason: 'Annual index',
    evidenceReference: null,
  });
  await page.getByRole('tab', { name: 'Amendments' }).click();
  await page.getByRole('button', { name: 'Submit CTA-261209-143005' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByText('Amendment submitted')).toBeVisible();
  await page.getByRole('button', { name: 'Approve / reject CTA-261209-143005' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Record decision' }).click();
  await expect(page.getByText('Decision recorded')).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    decision: 'Approved',
    contentFingerprint: 'c'.repeat(64),
  });
  await page.getByRole('button', { name: 'Activate CTA-261209-143005' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Activate' }).click();
  await expect(page.getByText('Amendment activated')).toBeVisible();
  await page.getByRole('tab', { name: 'Services' }).click();
  await expect(page.getByText('AED 14.00')).toBeVisible();
  await expect(page.getByText('Version 2')).toBeVisible();

  await page.getByRole('tab', { name: 'Documents' }).click();
  await page.getByRole('button', { name: 'Add document' }).click();
  const dd = page.getByRole('dialog');
  await pick(dd.getByRole('combobox', { name: /^Document type/ }), 'dt-1');
  await dd.getByRole('textbox', { name: 'Document number' }).fill('SIG-1');
  await dd.getByRole('textbox', { name: 'File reference' }).fill('dms://contracts/sig-1.pdf');
  await dd.getByRole('button', { name: 'Add document' }).click();
  await expect(page.getByText('Document added')).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    documentTypeId: 'dt-1',
    isConfidential: false,
    amendmentId: null,
    verificationStatus: null,
  });
  await page.getByRole('button', { name: 'Verify SIG-1' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Record' }).click();
  await expect(page.getByText('Document checked')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Documents' }).getByText('Verified')).toBeVisible();
});

test('contracts: from an accepted quotation, then renew with a new price', async ({ page }) => {
  const state = await mockApi(page, manager);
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
        },
      ],
    },
  ];
  await signInReal(page);
  await page.goto('/crm/contracts');
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'New contract from a quotation' }).click();
  const fd = page.getByRole('main');
  await pick(fd.getByRole('combobox', { name: /^Quotation/ }), 'qt-9');
  await fd.getByRole('textbox', { name: 'Contract name' }).fill('From QT-9');
  await fd.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Contract CT-261209-143005' })).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    quotationId: 'qt-9',
    contractNumber: 'CT-261209-143005',
    fuelSurchargePct: null,
  });
  await expect(page.getByRole('link', { name: 'QT-9' })).toBeVisible();
  await expect(page.getByText('AED 20.00')).toBeVisible();

  await page.getByRole('button', { name: 'Change status' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Change status' }).click();
  await expect(page.getByText('Status changed')).toBeVisible();

  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'New renewal' }).click();
  const rd = page.getByRole('dialog');
  await rd.getByRole('textbox', { name: 'New price Pallet storage' }).fill('22');
  await rd.getByRole('textbox', { name: 'New payment days' }).fill('45');
  await rd.getByRole('button', { name: 'Save renewal' }).click();
  await expect(rd.getByText('Give the reason.')).toBeVisible();
  await rd.getByRole('textbox', { name: /^Reason/ }).fill('Customer renews for 2028');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await rd.getByRole('button', { name: 'Save renewal' }).click();
  await expect(page.getByText('Renewal saved as draft')).toBeVisible();
  const body = state.posts.at(-1)!.body as Record<string, unknown>;
  expect(body).toMatchObject({
    renewalType: 'Renewal',
    proposedRatesJson: '[{"serviceId":"svc-1","agreedUnitSellingPrice":22}]',
    proposedTermsJson: '{"paymentTermsDays":45}',
    noticeDate: null,
    reason: 'Customer renews for 2028',
  });
  // Dates are shown as people read them (e.g. "8 Dec 2028"), in the business locale and time zone.
  const to = new Intl.DateTimeFormat('en-AE', { dateStyle: 'medium', timeZone: 'Asia/Dubai' }).format(
    new Date(String(body.proposedEffectiveTo).slice(0, 10)),
  );
  await page.getByRole('tab', { name: 'Renewals' }).click();
  await expect(page.getByText('Pallet storage → AED 22.00 · 45 days to pay')).toBeVisible();
  await page.getByRole('button', { name: `Submit renewal to ${to}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit' }).click();
  await page.getByRole('button', { name: `Approve / reject renewal to ${to}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Record decision' }).click();
  await page.getByRole('button', { name: `Activate renewal to ${to}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Activate' }).click();
  await expect(page.getByText('Renewal activated')).toBeVisible();
  await expect(page.getByText(new RegExp(`→ ${to}`)).first()).toBeVisible();
});

test('projects: create without cost rights, add and complete a milestone, activate', async ({ page }) => {
  const state = await mockApi(page, manager);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await openMenu(page, 'Sales');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Customer projects' })).toBeVisible();
  await page.getByRole('button', { name: 'New project' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'New project' })).toBeVisible();
  const nd = page.getByRole('main');
  await expect(nd.getByRole('textbox', { name: /Estimated cost/ })).toHaveCount(0);
  await nd.getByRole('textbox', { name: 'Project name' }).fill('Expo fit-out');
  await pick(nd.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
  await nd.getByRole('textbox', { name: /^Estimated revenue/ }).fill('50000');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await nd.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Project PRJ-261209-143005' })).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    projectCode: 'PRJ-261209-143005',
    customerId: 'cust-1',
    estimatedRevenue: 50000,
    estimatedCost: null,
    contractId: null,
  });
  await expect(page.getByText('Estimated cost')).toHaveCount(0);

  await page.getByRole('button', { name: 'Add milestone' }).click();
  const md = page.getByRole('dialog');
  await md.getByRole('textbox', { name: 'Name' }).fill('Site survey');
  await md.getByRole('button', { name: 'Add milestone' }).click();
  await expect(page.getByText('Milestone added')).toBeVisible();
  await page.getByRole('button', { name: 'Update Site survey' }).click();
  const ud = page.getByRole('dialog');
  await ud.getByRole('textbox', { name: /^Status/ }).fill('Completed');
  await ud.getByLabel('Actual completion date').fill('2026-12-09');
  await ud.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Milestone saved')).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    name: 'Site survey',
    status: 'Completed',
    actualCompletionDate: '2026-12-09',
    concurrencyStamp: 'ms-1',
  });

  await page.getByRole('button', { name: 'Change status' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Change status' }).click();
  await expect(page.getByText('Status changed')).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({ targetStatus: 'Active', concurrencyStamp: 'ps-1' });
  await page.getByRole('tab', { name: 'Status history' }).click();
  await expect(page.getByText('Draft → Active')).toBeVisible();
});

test('contracts and projects: hidden and denied without permission', async ({ page }) => {
  await mockApi(page, { userCategory: 'Internal', mfa: 'none', permissions: ['master.customer.view'] });
  await signInReal(page);
  await page.goto('/home');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await openMenu(page, 'Sales');
  await expect(nav.getByRole('link', { name: 'Contracts' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Projects' })).toHaveCount(0);
  await page.goto('/crm/contracts');
  await expect(page.getByText(/Access denied|You do not have permission/).first()).toBeVisible();
  await page.goto('/crm/projects');
  await expect(page.getByText(/Access denied|You do not have permission/).first()).toBeVisible();
});
