import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState } from './mock-api';
import { opsR3Mock } from './mocks/ops-billing-r3';

/** GAP-A: sales order → job, contract → sales order, contract → job against a simulated AENIX API. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const C = (s: string) => `commercial.${s}`;
const planner = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    ...['sales_order.view', 'sales_order.convert', 'contract.view', 'quotation.view'].map(C),
    'operations.job.view',
    'operations.job.convert',
    'operations.job.allocate',
    'master.customer.view',
    'master.service.view',
    'master.reference.view',
  ],
};

function seed(state: MockState) {
  state.masters.customers = [
    { id: 'cust-1', code: 'ACME', name: 'Acme Trading', status: 'Active', concurrencyStamp: 'c' },
  ];
  state.masters.salesOrders = [
    {
      id: 'so-1',
      orderNumber: 'SO-0001',
      orderDate: '2026-12-01',
      customerId: 'cust-1',
      customerCode: 'ACME',
      customerName: 'Acme Trading',
      customerPoRef: null,
      customerExternalRef: null,
      sourceType: 'Direct',
      quotationId: null,
      quotationNumber: null,
      contractId: null,
      contractNumber: null,
      projectId: null,
      projectCode: null,
      currency: 'AED',
      expectedServiceDate: null,
      transportMode: null,
      originLocation: null,
      destinationLocation: null,
      subtotalAmount: 500,
      commercialStatus: 'Confirmed',
      executionStatus: 'NotStarted',
      billingStatus: 'Unavailable',
      currentVersionNumber: 1,
      confirmedAtUtc: '2026-12-02T08:00:00Z',
      cancelledAtUtc: null,
      cancellationReason: null,
      notes: null,
      concurrencyStamp: 'ss-1',
      lines: [
        {
          id: 'sol-1',
          versionNumber: 1,
          serviceId: 'svc-1',
          serviceCode: 'STOR',
          serviceName: 'Storage',
          serviceCategory: 'Warehouse',
          description: 'Pallet storage',
          orderedQuantity: 10,
          cancelledQuantity: 0,
          remainingQuantity: 10,
          allocatedQuantity: null,
          completedQuantity: null,
          unitOfMeasure: 'PLT',
          currency: 'AED',
          unitSellingPrice: 50,
          commercialAmount: 500,
          rateSourceType: 'Manual',
          sourceQuotationLineId: null,
          sourceContractLineId: null,
          isUnpriced: false,
        },
      ],
    },
  ];
  state.masters.contracts = [
    {
      id: 'con-1',
      contractNumber: 'CT-0001',
      contractName: 'Storage 2027',
      contractDescription: null,
      customerId: 'cust-1',
      customerCode: 'ACME',
      customerName: 'Acme Trading',
      sourceQuotationId: null,
      sourceQuotationNumber: null,
      currency: 'AED',
      effectiveFrom: '2026-01-01',
      effectiveTo: '2027-12-31',
      paymentTermsDays: 30,
      commercialTerms: null,
      remarks: null,
      currentVersionNumber: 1,
      status: 'Active',
      fuelSurchargePct: null,
      minimumMonthlyStorage: null,
      storageFreeDays: null,
      concurrencyStamp: 'cs-1',
      lines: [
        {
          id: 'cl-1',
          contractId: 'con-1',
          versionNumber: 1,
          serviceId: 'svc-1',
          serviceCode: 'STOR',
          serviceName: 'Storage',
          description: 'Pallet storage',
          unitOfMeasure: 'PLT',
          currency: 'AED',
          agreedUnitSellingPrice: 40,
          estimatedQuantity: null,
          sourceRateType: 'Manual',
          remarks: null,
        },
      ],
    },
  ];
}

test('sales order: Create job allocates the confirmed order and opens the new job', async ({ page }) => {
  const state = await mockApi(page, planner);
  await page.clock.setFixedTime(new Date(2026, 11, 25, 9, 15, 0));
  seed(state);
  await signInReal(page);
  await page.goto('/crm/sales-orders/so-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Sales order SO-0001' })).toBeVisible();
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Create job' }).click();
  const dlg = page.getByRole('dialog', { name: 'Create job' });
  await expect(dlg).toBeVisible();
  expect((await axe(page).include('dialog[open]').analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Create job' }).click();
  await expect(page).toHaveURL(/\/ops\/jobs\/job-1$/);
  const post = state.posts.find((p) => p.url === '/api/v1/operations/jobs/from-sales-order')!;
  expect(post.body).toMatchObject({
    salesOrderId: 'so-1',
    jobNumber: 'JOB-261225-091500',
    jobDate: '2026-12-25',
    ownerUserId: null,
    lineAllocations: null,
  });
  expect(typeof (post.body as Record<string, unknown>).idempotencyKey).toBe('string');
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('contract: Create sales order and Create job from an active contract', async ({ page }) => {
  const state = await mockApi(page, planner);
  await page.clock.setFixedTime(new Date(2026, 11, 25, 9, 15, 0));
  seed(state);
  await signInReal(page);
  await page.goto('/crm/contracts/con-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Contract CT-0001' })).toBeVisible();

  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Create sales order' }).click();
  let dlg = page.getByRole('dialog', { name: 'Create sales order' });
  await expect(dlg).toBeVisible();
  // No quantity yet: the dialog asks for one before sending anything.
  await dlg.getByRole('button', { name: 'Create sales order' }).click();
  await expect(dlg.getByRole('alert')).toHaveText('Enter a quantity for at least one service.');
  await dlg.getByRole('textbox', { name: 'Pallet storage (PLT)' }).fill('4');
  expect((await axe(page).include('dialog[open]').analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Create sales order' }).click();
  await expect(page).toHaveURL(/\/crm\/sales-orders\/so-2$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Sales order SO-261225-091500' })).toBeVisible();
  expect(
    state.posts.find((p) => p.url === '/api/v1/commercial/sales-orders/from-contract')!.body,
  ).toMatchObject({
    contractId: 'con-1',
    orderNumber: 'SO-261225-091500',
    orderDate: '2026-12-25',
    effectiveServiceDate: '2026-12-25',
    lines: [{ contractLineId: 'cl-1', orderedQuantity: 4, expectedServiceDate: '2026-12-25' }],
  });

  await page.goto('/crm/contracts/con-1');
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Create job' }).click();
  dlg = page.getByRole('dialog', { name: 'Create job' });
  await dlg.getByRole('textbox', { name: 'Pallet storage (PLT)' }).fill('2');
  await dlg.getByRole('button', { name: 'Create job' }).click();
  await expect(page).toHaveURL(/\/ops\/jobs\/job-1$/);
  expect(state.posts.find((p) => p.url === '/api/v1/operations/jobs/from-contract')!.body).toMatchObject({
    contractId: 'con-1',
    jobNumber: 'JOB-261225-091500',
    effectiveServiceDate: '2026-12-25',
    lines: [{ contractLineId: 'cl-1', orderedQuantity: 2 }],
  });
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('conversions stay hidden without the permission or the right status', async ({ page }) => {
  const state = await mockApi(page, {
    ...planner,
    permissions: planner.permissions.filter((p) => p !== 'operations.job.convert'),
  });
  seed(state);
  state.masters.contracts![0]!.status = 'Draft';
  await signInReal(page);
  await page.goto('/crm/sales-orders/so-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Sales order SO-0001' })).toBeVisible();
  await page.getByRole('button', { name: 'More actions' }).click();
  await expect(page.getByRole('menuitem', { name: 'Create job' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/crm/contracts/con-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Contract CT-0001' })).toBeVisible();
  const more = page.getByRole('button', { name: 'More actions' });
  if (await more.count()) {
    await more.click();
    await expect(page.getByRole('menuitem', { name: /^Create / })).toHaveCount(0);
  }
});

test('sales order Create job: a taken number retries with the same key; a replay opens the existing job', async ({
  page,
}) => {
  const state = await mockApi(page, planner);
  await page.clock.setFixedTime(new Date(2026, 11, 25, 9, 15, 0));
  seed(state);
  const r3 = opsR3Mock({ takenJobNumbers: ['JOB-261225-091500'] });
  Object.assign(state, { opsR3: r3 });
  await signInReal(page);
  const createJob = async () => {
    await page.goto('/crm/sales-orders/so-1');
    await expect(page.getByRole('heading', { level: 1, name: 'Sales order SO-0001' })).toBeVisible();
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Create job' }).click();
    await page
      .getByRole('dialog', { name: 'Create job' })
      .getByRole('button', { name: 'Create job' })
      .click();
  };
  await createJob();
  await expect(page).toHaveURL(/\/ops\/jobs\/job-1$/);
  await expect(page.getByText('Job created as draft')).toBeVisible();
  // C9: the retry after "number taken" is the same request with the same idempotency key.
  const sent = r3.writes.filter((w) => w.path === '/api/v1/operations/jobs/from-sales-order');
  expect(sent.map((w) => w.body.jobNumber)).toEqual(['JOB-261225-091500', 'JOB-261225-091500-2']);
  expect(sent[1]!.body.idempotencyKey).toBe(sent[0]!.body.idempotencyKey);
  expect({ ...sent[1]!.body, jobNumber: null }).toEqual({ ...sent[0]!.body, jobNumber: null });

  // C7: the server answers an existing conversion: say so and open that job, no second job.
  r3.replayJob = state.masters.jobs![0];
  await createJob();
  await expect(page.getByText('This job was already created — opening it.')).toBeVisible();
  await expect(page).toHaveURL(/\/ops\/jobs\/job-1$/);
  expect(state.masters.jobs).toHaveLength(1);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('contract Create job: a replayed conversion says the job already exists and opens it', async ({
  page,
}) => {
  const state = await mockApi(page, planner);
  await page.clock.setFixedTime(new Date(2026, 11, 25, 9, 15, 0));
  seed(state);
  const r3 = opsR3Mock();
  Object.assign(state, { opsR3: r3 });
  await signInReal(page);
  const createJob = async () => {
    await page.goto('/crm/contracts/con-1');
    await expect(page.getByRole('heading', { level: 1, name: 'Contract CT-0001' })).toBeVisible();
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Create job' }).click();
    const dlg = page.getByRole('dialog', { name: 'Create job' });
    await dlg.getByRole('textbox', { name: 'Pallet storage (PLT)' }).fill('2');
    await dlg.getByRole('button', { name: 'Create job' }).click();
  };
  await createJob();
  await expect(page).toHaveURL(/\/ops\/jobs\/job-1$/);
  await expect(page.getByText('Job JOB-261225-091500 created as draft')).toBeVisible();
  r3.replayJob = state.masters.jobs![0];
  await createJob();
  await expect(page.getByText('This job was already created — opening it.')).toBeVisible();
  await expect(page).toHaveURL(/\/ops\/jobs\/job-1$/);
  expect(state.masters.jobs).toHaveLength(1);
});
