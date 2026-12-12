import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState, pick } from './mock-api';
import { openMenu } from './helpers';

/** FE-INT-03-C: fleet (OP009) against a simulated AENIX API. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const F = (s: string) => `operations.fleet.${s}`;
const dispatcher = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    ...[
      'overview',
      'trip_view',
      'trip_manage',
      'trip_schedule',
      'resource_allocate',
      'dispatch',
      'tracking_update',
      'trip_complete',
      'pod_verify',
      'expense_manage',
      'expense_approve',
      'maintenance_manage',
      'maintenance_close',
      'document_manage',
      'document_verify',
    ].map(F),
    'operations.job.view',
    'master.fleet.view',
    'document.config.view',
  ],
};

function seed(state: MockState) {
  state.masters.vehicles = [
    {
      id: 'veh-1',
      vehicleCode: 'TRK-01',
      registrationNumber: 'DXB 12345',
      status: 'Active',
      concurrencyStamp: 'v',
    },
    {
      id: 'veh-2',
      vehicleCode: 'TRK-02',
      registrationNumber: 'DXB 55555',
      status: 'Active',
      concurrencyStamp: 'v',
    },
  ];
  state.masters['document-types'] = [
    { id: 'dt-1', code: 'MULKIYA', name: 'Vehicle registration', status: 'Active', concurrencyStamp: 'x' },
  ];
  state.masters.drivers = [
    { id: 'drv-1', driverCode: 'D-01', fullName: 'Sami Khan', status: 'Active', concurrencyStamp: 'd' },
  ];
  state.masters.jobs = [
    {
      id: 'job-1',
      jobNumber: 'JOB-0001',
      jobDate: '2026-12-01',
      customerName: 'Acme Trading',
      sourceType: 'Direct',
      currency: 'AED',
      operationalStatus: 'Confirmed',
      billingStatus: 'Unavailable',
      completionProgressPercent: 0,
      serviceCategories: [],
      assignedEmployeeIds: [],
      concurrencyStamp: 'j1',
      services: [
        {
          id: 'line-1',
          serviceCode: 'TRK',
          description: 'Trucking Jebel Ali to Abu Dhabi',
          orderedQuantity: '1',
          completedQuantity: 0,
          remainingQuantity: '1',
          unitOfMeasure: 'TRIP',
          operationalStatus: 'Confirmed',
          concurrencyStamp: 'ls-1',
        },
      ],
    },
    {
      id: 'job-2',
      jobNumber: 'JOB-0002',
      customerName: 'Draft Co',
      operationalStatus: 'Draft',
      services: [],
      concurrencyStamp: 'j2',
    },
  ];
}

test('fleet: trip created from a job line, scheduled, allocated, dispatched, tracked and completed by POD', async ({
  page,
}) => {
  const state = await mockApi(page, dispatcher);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await openMenu(page, 'Operations');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Fleet & trips' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Fleet' })).toBeVisible();
  await expect(page.getByText('2 / 2')).toBeVisible();
  await expect(page.getByText(/GPS telemetry is not connected/)).toBeVisible();
  await expect(page.getByText('No trips yet')).toBeVisible();

  await page.getByRole('button', { name: 'New trip' }).click();
  const dialog = page.getByRole('dialog');
  const jobSelect = dialog.getByRole('combobox', { name: 'Job', exact: true });
  await expect(jobSelect.locator('option', { hasText: 'JOB-0002' })).toHaveCount(0);
  await pick(jobSelect, 'job-1');
  await pick(dialog.getByRole('combobox', { name: 'Job service line' }), 'line-1');
  await dialog.getByLabel('Planned departure').fill('2026-12-10T08:00');
  await dialog.getByLabel('Planned arrival').fill('2026-12-10T14:00');
  await dialog.getByRole('button', { name: 'Create trip' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'TRP-0001' })).toBeVisible();
  expect(state.posts.find((p) => p.url === '/api/v1/operations/fleet/trips')?.body).toMatchObject({
    tripNumber: null,
    jobId: 'job-1',
    jobServiceLineId: 'line-1',
    cargoQuantity: '1',
    cargoUom: 'TRIP',
    cargoDescription: 'Trucking Jebel Ali to Abu Dhabi',
    executionComponentType: null,
    legs: null,
  });

  await page.getByRole('button', { name: 'Schedule' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Schedule' }).click();
  await expect(page.getByText('Scheduled', { exact: true }).first()).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/schedule'))?.body).toMatchObject({
    concurrencyStamp: 't1',
  });

  await page.getByRole('button', { name: 'Allocate resources' }).click();
  const alloc = page.getByRole('dialog');
  await alloc.getByRole('button', { name: 'Allocate' }).click();
  await expect(
    page.getByText('Choose at least one vehicle, driver or equipment', { exact: true }),
  ).toBeVisible();
  await pick(alloc.getByRole('combobox', { name: 'Vehicle' }), 'veh-1');
  await pick(alloc.getByRole('combobox', { name: 'Driver' }), 'drv-1');
  await alloc.getByRole('button', { name: 'Allocate' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Allocate resources to TRP-0001' })).toBeHidden();
  expect(state.posts.find((p) => p.url.endsWith('/allocate'))?.body).toMatchObject({
    concurrencyStamp: 't1+',
    vehicleId: 'veh-1',
    driverId: 'drv-1',
    dedicatedReservationId: null,
  });

  await page.getByRole('button', { name: 'Dispatch' }).click();
  const disp = page.getByRole('dialog');
  await disp.getByRole('textbox', { name: 'Opening odometer' }).fill('120500');
  await disp.getByRole('button', { name: 'Dispatch' }).click();
  await expect(page.getByText('Dispatched', { exact: true }).first()).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/dispatch'))?.body).toMatchObject({
    concurrencyStamp: 't1++',
    openingOdometer: '120500',
  });

  await page.getByRole('button', { name: 'Record event' }).click();
  const ev = page.getByRole('dialog');
  await pick(ev.getByRole('combobox', { name: 'Event type' }), 'LocationUpdate');
  await ev.getByRole('textbox', { name: 'Location text' }).fill('Ghantoot');
  await ev.getByRole('button', { name: 'Record event' }).click();
  await expect(page.getByText('In Transit', { exact: true }).first()).toBeVisible();
  const evPost = state.posts.find((p) => p.url.endsWith('/events'));
  expect(evPost?.body).not.toHaveProperty('concurrencyStamp');

  await page.getByRole('button', { name: 'Submit POD' }).click();
  const pod = page.getByRole('dialog');
  await pod.getByRole('button', { name: 'Submit POD' }).click();
  await expect(pod.getByText('Enter recipient name')).toBeVisible();
  await pod.getByRole('textbox', { name: 'Delivered quantity' }).fill('1');
  await pod.getByRole('textbox', { name: 'Recipient name' }).fill('Omar at gate 4');
  await pod.getByRole('button', { name: 'Submit POD' }).click();
  await page.getByRole('tab', { name: /Delivery evidence/ }).click();
  await expect(page.getByRole('cell', { name: 'Omar at gate 4' })).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/pod'))?.body).toMatchObject({
    attachmentVerified: false,
    attachmentId: null,
    recipientName: 'Omar at gate 4',
  });

  await page.getByRole('button', { name: 'Verify', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText('Completed', { exact: true }).first()).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/verify'))?.body).toMatchObject({
    concurrencyStamp: 'pd1',
    approve: true,
  });
  await expect(page.getByRole('button', { name: 'Correct' })).toBeHidden(); // no trip_correct
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('fleet registers: expenses approve, document add and verify, maintenance close needs roadworthiness, toll import', async ({
  page,
}) => {
  const state = await mockApi(page, dispatcher);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  state.masters['fleet-expenses'] = [
    {
      id: 'ex-1',
      sourceCategory: 'Fuel',
      vehicleId: 'veh-1',
      expenseDateUtc: '2026-12-05T09:00:00Z',
      totalAmount: '180.00',
      currency: 'AED',
      receiptReference: 'ENOC-881',
      approvalStatus: 'Submitted',
      allocatedAmount: 0,
      concurrencyStamp: 'e1',
    },
  ];
  state.masters['fleet-maintenance'] = [
    {
      id: 'mt-1',
      maintenanceNumber: 'MNT-0001',
      vehicleId: 'veh-2',
      classification: 'Scheduled',
      executionType: 'Internal',
      plannedStartUtc: '2026-12-06T06:00:00Z',
      plannedEndUtc: '2026-12-06T12:00:00Z',
      operationalStatus: 'InProgress',
      concurrencyStamp: 'm1',
    },
  ];
  await signInReal(page);
  await page.goto('/ops/fleet');

  await page.getByRole('tab', { name: 'Availability' }).click();
  await expect(page.getByText('Registration expired')).toBeVisible();

  await page.getByRole('tab', { name: 'Expenses' }).click();
  await expect(page.getByRole('cell', { name: /TRK-01/ })).toBeVisible();
  await page.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Approved', { exact: true })).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/ex-1/approve'))?.body).toMatchObject({
    concurrencyStamp: 'e1',
  });

  await page.getByRole('textbox', { name: 'Source system' }).fill('Salik');
  await page
    .getByRole('textbox', { name: 'Rows (CSV)' })
    .fill(
      'TRK-01,2026-12-05T08:00:00Z,Al Barsha,4,AED,SLK-1\nXYZ-9,2026-12-05T09:00:00Z,Al Safa,4,AED,SLK-2',
    );
  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByText(/Preview: 2 rows · 1 valid/)).toBeVisible();
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByText(/Imported: 2 rows/)).toBeVisible();
  const imports = state.posts.filter((p) => p.url.endsWith('/tolls/import'));
  expect(imports.map((p) => (p.body as { commit: boolean }).commit)).toEqual([false, true]);

  await page.getByRole('tab', { name: 'Maintenance' }).click();
  await expect(page.getByText(/cannot be created here yet/)).toBeVisible();
  await page.getByRole('button', { name: 'Close MNT-0001', exact: true }).click();
  const close = page.getByRole('dialog');
  await close.getByRole('textbox', { name: 'Meter reading' }).fill('121000');
  await close.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByText('Confirm the vehicle is roadworthy before closing')).toBeVisible();
  await close.getByRole('checkbox', { name: 'Roadworthiness verified' }).check();
  await close.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByText('Closed', { exact: true })).toBeVisible();

  await page.getByRole('tab', { name: 'Documents' }).click();
  await page.getByRole('button', { name: 'Add document' }).click();
  const doc = page.getByRole('dialog');
  await doc.getByRole('textbox', { name: 'Document number' }).fill('MULKIYA-2027');
  await pick(doc.getByRole('combobox', { name: 'Document type' }), 'dt-1');
  await doc.getByLabel('Expiry date').fill('2027-12-31');
  await doc.getByRole('button', { name: 'Add document' }).click();
  await expect(page.getByText('Choose the vehicle this document belongs to')).toBeVisible();
  await pick(doc.getByRole('combobox', { name: 'Vehicle' }), 'veh-1');
  await doc.getByRole('button', { name: 'Add document' }).click();
  await expect(page.getByRole('cell', { name: /^MULKIYA-2027/ })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Vehicle: TRK-01 (DXB 12345)' })).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/fleet/documents'))?.body).toMatchObject({
    resourceType: 'Vehicle',
    vehicleId: 'veh-1',
    attachmentVerified: false,
    attachmentId: null,
  });
  await page.getByRole('button', { name: 'Verify MULKIYA-2027', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText('Verified', { exact: true })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('fleet: without fleet rights the page is denied and no trips are requested', async ({ page }) => {
  const state = await mockApi(page, {
    userCategory: 'Internal',
    mfa: 'none',
    permissions: ['operations.job.view'],
  });
  await signInReal(page);
  await page.goto('/ops/fleet');
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Fleet & trips' }),
  ).toHaveCount(0);
  expect(state.listQueries.filter((q) => q.startsWith('fleet'))).toEqual([]);
});
