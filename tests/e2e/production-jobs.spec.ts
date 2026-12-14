import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, pick } from './mock-api';
import { openMenu } from './helpers';

/** FE-INT-03-A: prototype-shaped live menu + jobs (work orders) against a simulated AENIX API. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const ops = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    'operations.job.view',
    'operations.job.manage',
    'operations.job.execute',
    'operations.job.complete',
    'operations.job.cancel',
    'master.customer.view',
    'master.service.view',
  ],
};

test('live menu shows only connected screens: no "Soon" items, empty groups hidden', async ({ page }) => {
  await mockApi(page, ops);
  await signInReal(page);
  await page.goto('/home');
  const nav = page.getByRole('navigation', { name: 'Main' });
  // UX-002-A: modules are expandable groups; only modules with a connected, permitted screen appear.
  for (const g of ['Operations', 'Sales', 'Items & pricing'])
    await expect(nav.getByRole('button', { name: g, exact: true })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Purchases', exact: true })).toHaveCount(0);
  await openMenu(page, 'Operations');
  await openMenu(page, 'Sales');
  await expect(nav.getByRole('link', { name: 'Jobs', exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Customers' })).toBeVisible();
  // Unbuilt screens are not listed at all, and groups with nothing connected are hidden.
  await expect(nav.getByText('Soon', { exact: true })).toHaveCount(0);
  await expect(nav.getByText('Enquiries')).toHaveCount(0);
  // Items the user lacks permission for are hidden (vendors: no master.vendor.view).
  await expect(nav.getByText('Vendors', { exact: true })).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('jobs: create a draft with a standard-priced line, confirm, start and complete it', async ({ page }) => {
  const state = await mockApi(page, ops);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  state.masters.customers = [
    { id: 'cu-1', code: 'ACME', name: 'Acme Trading', status: 'Active', concurrencyStamp: 'c' },
  ];
  state.masters.services = [
    {
      id: 'sv-1',
      code: 'FCL',
      name: 'FCL import',
      uomCode: 'CNTR',
      standardSellingPrice: '200.00',
      status: 'Active',
      concurrencyStamp: 's',
    },
  ];
  await signInReal(page);
  await page.goto('/ops/jobs');
  await expect(page.getByRole('heading', { level: 1, name: 'Jobs' })).toBeVisible();
  await expect(page.getByText('No jobs yet')).toBeVisible();

  await page.getByRole('button', { name: 'New job' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Create draft job' }).click();
  await expect(dialog.getByRole('link', { name: 'Line 1: choose a service' })).toBeVisible();
  await pick(dialog.getByRole('combobox', { name: 'Customer' }), 'cu-1');
  await pick(dialog.getByRole('combobox', { name: 'Service', exact: true }), 'sv-1');
  await expect(dialog.getByRole('textbox', { name: 'Unit selling price' })).toHaveValue('200.00');
  await expect(dialog.getByRole('textbox', { name: 'Unit of measure' })).toHaveValue('CNTR');
  await dialog.getByRole('textbox', { name: 'Ordered quantity' }).fill('2');
  await dialog.getByRole('button', { name: 'Create draft job' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'JOB-261209-143005' })).toBeVisible();
  const post = state.posts.find((p) => p.url === '/api/v1/operations/jobs');
  expect(post?.body).toMatchObject({
    jobNumber: 'JOB-261209-143005',
    customerId: 'cu-1',
    currency: 'AED',
    assignedEmployeeIds: null,
    services: [
      {
        serviceId: 'sv-1',
        orderedQuantity: '2',
        unitOfMeasure: 'CNTR',
        unitSellingPrice: '200.00',
        rateSourceType: 'StandardServicePrice',
        isUnpriced: false,
        manualPriceReason: null,
        currency: null,
      },
    ],
  });
  expect(typeof (post?.body as { idempotencyKey?: unknown }).idempotencyKey).toBe('string');
  await expect(page.getByText('Confirm the job')).toBeVisible();

  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm job' }).click();
  await expect(page.getByText('Job confirmed')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/confirm'))?.body).toEqual({
    concurrencyStamp: 'js-1',
    reason: null,
  });

  await page.getByRole('button', { name: 'Start FCL' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start execution' }).click();
  await expect(page.getByText('FCL started')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/start'))?.body).toMatchObject({ concurrencyStamp: 'ls-1' });

  await page.getByRole('button', { name: 'Complete FCL' }).click();
  const complete = page.getByRole('dialog');
  await expect(complete.getByRole('textbox', { name: 'Completed quantity' })).toHaveValue('2');
  await complete.getByRole('button', { name: 'Record completion' }).click();
  await expect(page.getByText('Completion recorded for FCL')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/complete'))?.body).toMatchObject({
    concurrencyStamp: 'ls-1+',
    completedQuantity: '2',
    verifiedActualCostAmount: null,
  });

  await page.getByRole('tab', { name: 'History' }).click();
  await expect(page.getByRole('cell', { name: 'Job created' })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('link', { name: 'Jobs', exact: true }).first().click();
  await expect(page.getByRole('cell', { name: 'JOB-261209-143005', exact: true })).toBeVisible();
});

test('jobs: cancel needs a reason; without job rights the list is denied', async ({ page }) => {
  const state = await mockApi(page, ops);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  state.masters.jobs = [
    {
      id: 'job-9',
      jobNumber: 'JOB-0009',
      jobDate: '2026-12-01',
      customerName: 'Acme Trading',
      sourceType: 'Direct',
      currency: 'AED',
      operationalStatus: 'Draft',
      billingStatus: 'Unavailable',
      completionProgressPercent: 0,
      serviceCategories: [],
      assignedEmployeeIds: [],
      concurrencyStamp: 'j9',
      services: [],
    },
  ];
  await signInReal(page);
  await page.goto('/ops/jobs/job-9');
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Cancel job' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Cancel job' }).click();
  await expect(dialog.getByText('Enter reason')).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Reason' }).fill('Customer withdrew');
  await dialog.getByRole('button', { name: 'Cancel job' }).click();
  await expect(page.getByText('Job cancelled')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/cancel'))?.body).toEqual({
    concurrencyStamp: 'j9',
    reason: 'Customer withdrew',
  });
});

test('jobs: hidden and denied without operations.job.view', async ({ page }) => {
  await mockApi(page, { ...ops, permissions: ['master.customer.view'] });
  await signInReal(page);
  await page.goto('/ops/jobs');
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Operations', exact: true }),
  ).toHaveCount(0);
});
