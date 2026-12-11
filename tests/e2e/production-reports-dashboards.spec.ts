import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';

/** FE-INT-07-C: reports centre, report runner, exceptions, KPI definitions, schedules and dashboards. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const staff = (permissions: string[]) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions,
});

const report = (code: string, name: string, module: string, extra: Record<string, unknown> = {}) => ({
  reportCode: code,
  displayName: name,
  module,
  description: `${name} description.`,
  requiredPermission: `reports.${module.toLowerCase()}.view`,
  secondaryPermission: null,
  resourceScope: 'Customer',
  supportedFilters: ['FromDate', 'ToDate', 'CustomerId', 'Status'],
  dateSemantics: 'JobDate',
  currencySemantics: 'AED',
  availableDimensions: ['Customer'],
  supportedFormats: ['JSON', 'XLSX', 'CSV', 'PDF'],
  supportsDrillDown: true,
  basis: 'Operational',
  isActive: true,
  isRestricted: false,
  restrictionReason: null,
  ...extra,
});

const kpi = (code: string, name: string, extra: Record<string, unknown> = {}) => ({
  kpiCode: code,
  name,
  category: 'Operations',
  value: 12,
  formattedValue: '12',
  unit: 'Count',
  currencyCode: null,
  availabilityStatus: 'Available',
  comparisonValue: 10,
  absoluteVariance: 2,
  percentageVariance: 20,
  direction: 'Up',
  favorableDirection: 'Up',
  drillDownAvailable: true,
  drillDownReportCode: 'RPT-OPS-JOB-REGISTER',
  drillDownRoute: '/reports/RPT-OPS-JOB-REGISTER',
  reportingBasis: 'Operational',
  note: null,
  ...extra,
});

function seed(state: MockState) {
  state.masters.customers = [
    { id: 'cust-1', code: 'ACME', name: 'Acme Trading', status: 'Active', concurrencyStamp: 'c' },
    { id: 'cust-2', code: 'BETA', name: 'Beta Foods', status: 'Active', concurrencyStamp: 'c' },
  ];
  state.reporting = {
    catalogue: [
      report('RPT-OPS-JOB-REGISTER', 'Job register', 'Operations'),
      report('RPT-FIN-AR-AGING', 'Receivables ageing', 'Finance', { supportedFilters: ['AsOfDate'] }),
      report('RPT-FIN-CASH-FLOW-STATEMENT', 'Cash flow statement', 'Finance', {
        isRestricted: true,
        restrictionReason: 'Use the cash movement register instead.',
      }),
      report('RPT-WH-STOCK-POSITION', 'Stock position', 'Warehouse'),
    ],
    kpis: [
      {
        kpiCode: 'KPI-OPS-OPEN-JOBS',
        name: 'Open jobs',
        category: 'Operations',
        description: 'Jobs not yet completed.',
        businessPurpose: 'Watch the workload.',
        formula: 'COUNT(open jobs)',
        sourceEntity: 'Jobs',
        sourceStateEligibility: 'Open',
        dateBasis: 'JobDate',
        currencyBasis: 'N/A',
        includedTransactionTypes: 'Jobs',
        excludedTransactionTypes: 'Cancelled',
        reversalTreatment: 'N/A',
        nullBehavior: 'Shows 0',
        zeroDenominatorBehavior: 'N/A',
        requiredPermission: 'reports.operations.view',
        drillDownReportCode: 'RPT-OPS-JOB-REGISTER',
        favorableDirection: 'Down',
      },
    ],
    columns: [
      { key: 'JobNumber', header: 'Job No', dataType: 'Text', alignment: 'Left' },
      { key: 'JobDate', header: 'Date', dataType: 'Date', alignment: 'Left' },
      { key: 'CustomerName', header: 'Customer', dataType: 'Text', alignment: 'Left' },
      { key: 'Status', header: 'Status', dataType: 'Text', alignment: 'Left' },
    ],
    rows: [
      {
        JobNumber: 'JOB-1',
        JobDate: '2026-12-02',
        CustomerName: 'Acme Trading',
        Status: 'Open',
        CustomerId: 'cust-1',
      },
      {
        JobNumber: 'JOB-2',
        JobDate: '2026-12-03',
        CustomerName: 'Beta Foods',
        Status: 'Completed',
        CustomerId: 'cust-2',
      },
    ],
    applied: {
      fromDate: '2026-12-01',
      toDate: '2026-12-10',
      asOfDate: null,
      comparisonFromDate: null,
      comparisonToDate: null,
      comparisonPreset: null,
      currencyCode: null,
      status: null,
      activeDimensions: {},
      effectiveScope: 'Company',
    },
    exceptions: {
      generatedAtUtc: '2026-12-10T08:00:00Z',
      severityCounts: { High: 1, Medium: 1 },
      restrictedCategories: ['Finance'],
      items: [
        {
          exceptionCode: 'EXC-JOB-UNVERIFIED',
          category: 'Operations',
          severity: 'High',
          title: 'Unverified Completed Job',
          description: 'Job JOB-9 is pending verification.',
          sourceEntityType: 'Job',
          sourceEntityId: 'job-9',
          sourceDocumentNumber: 'JOB-9',
          financialExposureAed: null,
          requiredPermission: 'reports.operations.view',
          actionRoute: '/operations/jobs/job-9',
          detectedAtUtc: '2026-12-09T10:00:00Z',
        },
        {
          exceptionCode: 'EXC-PORTAL-STUCK',
          category: 'Portals',
          severity: 'Medium',
          title: 'Stuck Portal Submission',
          description: 'Submission is waiting.',
          sourceEntityType: 'PortalSubmission',
          sourceEntityId: 'ps-1',
          sourceDocumentNumber: 'POD',
          financialExposureAed: '1500.00',
          requiredPermission: 'portal.admin.submissions.view',
          actionRoute: '/portal/admin/submissions/ps-1',
          detectedAtUtc: '2026-12-08T10:00:00Z',
        },
      ],
    },
    savedFilters: [],
    schedules: [
      {
        id: 'sch-1',
        reportCode: 'RPT-OPS-JOB-REGISTER',
        name: 'Monthly job register',
        filtersJson: '{}',
        periodMode: 'PreviousMonth',
        outputFormat: 'XLSX',
        scheduleType: 'Monthly',
        scheduleExpression: 'MONTHLY:1@07:00',
        timeZoneId: 'Asia/Dubai',
        audienceType: 'Internal',
        status: 'Active',
        lastError: null,
        nextExecutionUtc: '2027-01-01T03:00:00Z',
        lastExecutedAtUtc: '2026-12-01T03:00:00Z',
        createdAtUtc: '2026-11-01T03:00:00Z',
      },
    ],
    runs: {
      'sch-1': [
        {
          id: 'run-1',
          scheduledReportId: 'sch-1',
          periodFrom: '2026-11-01',
          periodTo: '2026-11-30',
          status: 'Succeeded',
          rowCount: 42,
          fileName: 'RPT-OPS-JOB-REGISTER-20261201.xlsx',
          contentType: 'application/xlsx',
          failureReason: null,
          executedAtUtc: '2026-12-01T03:00:00Z',
        },
      ],
    },
    dashboard: {
      dashboardCode: 'EXECUTIVE',
      dashboardName: 'Executive Dashboard',
      fromDate: '2026-12-01',
      toDate: '2026-12-10',
      comparisonFromDate: '2026-11-21',
      comparisonToDate: '2026-11-30',
      reportingCurrency: 'AED',
      generatedAtUtc: '2026-12-10T08:00:00Z',
      dataFreshness: 'Live',
      appliedFilters: {},
      kpis: [
        kpi('KPI-OPS-OPEN-JOBS', 'Open jobs'),
        kpi('KPI-FIN-REVENUE', 'Recognised revenue', {
          value: null,
          formattedValue: 'Restricted',
          availabilityStatus: 'Restricted',
          percentageVariance: null,
          direction: null,
          drillDownAvailable: false,
        }),
        kpi('KPI-FIN-MARGIN', 'Gross margin', {
          value: null,
          formattedValue: 'N/A',
          availabilityStatus: 'Unavailable',
          percentageVariance: null,
          direction: 'Unavailable',
          drillDownAvailable: false,
        }),
      ],
      charts: [
        {
          seriesId: 'CHART-OPS-JOB-STATUS',
          title: 'Job Status Distribution',
          unit: 'Count',
          points: [
            { periodKey: 'Open', label: 'Open', value: 5, comparisonValue: 4, unit: 'Count' },
            { periodKey: 'Completed', label: 'Completed', value: 7, comparisonValue: null, unit: 'Count' },
          ],
        },
      ],
      restrictedSections: ['Financial'],
    },
    dashboardRequests: [],
    preferences: {},
  };
}

const FULL = [
  'reports.catalogue.view',
  'reports.operations.view',
  'reports.export',
  'reports.export_jobs.create',
  'reports.schedules.view',
  'reports.schedules.manage',
  'reports.exceptions.view',
  'dashboards.executive.view',
  'dashboards.operations.view',
  'master.customer.view',
];

test('reports centre: catalogue by area, run with a customer filter, server totals, drill-down, export, saved filters', async ({
  page,
}) => {
  const state = await mockApi(page, staff(FULL));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await page.getByRole('link', { name: 'Reports', exact: true }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Reports' })).toBeVisible();
  const categories = page.getByRole('navigation', { name: 'Report categories' });
  await expect(categories.getByRole('button', { name: /Jobs & operations/ })).toBeVisible();
  await expect(page.getByText('Not available')).toBeVisible();
  await expect(page.getByText('Use the cash movement register instead.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Financial reports' })).toBeVisible();
  // Receivables ageing needs reports.finance.view, which this user lacks.
  await expect(page.getByRole('link', { name: 'Receivables ageing' })).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Search reports' }).fill('stock');
  await expect(page.getByRole('link', { name: 'Job register', exact: true })).toHaveCount(0);
  await expect(
    page.getByRole('table', { name: 'All reports' }).getByText('Stock position', { exact: true }),
  ).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search reports' }).fill('');
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('link', { name: 'Job register', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Job register' })).toBeVisible();
  await expect(page.getByText('Choose your filters and run the report')).toBeVisible();
  // From after To is caught before sending.
  await page.getByLabel('From', { exact: true }).fill('2026-12-09');
  await page.getByLabel('To', { exact: true }).fill('2026-12-01');
  await page.getByRole('button', { name: 'Run report' }).click();
  await expect(page.getByText('The start date must be on or before the end date.')).toBeVisible();
  await page.getByLabel('To', { exact: true }).fill('2026-12-10');
  await pick(page.getByRole('combobox', { name: 'Customer' }), { label: 'ACME · Acme Trading' });
  await page.getByRole('button', { name: 'Run report' }).click();
  const table = page.getByRole('table', { name: 'Job register' });
  await expect(table.getByRole('cell', { name: 'JOB-1', exact: true })).toBeVisible();
  await expect(table.getByRole('cell', { name: 'JOB-2', exact: true })).toHaveCount(0);
  const exec = state.posts.find((p) => p.url.endsWith('/execute'));
  expect(exec?.body).toMatchObject({
    fromDate: '2026-12-09',
    toDate: '2026-12-10',
    customerId: 'cust-1',
    page: 1,
  });
  expect(exec?.body).not.toHaveProperty('status');
  // Totals are the server's, shown as given.
  await expect(page.getByText('Total in AED')).toBeVisible();
  await expect(page.getByText(/12,345\.50/).first()).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // Row drill-down narrows by the row's customer and shows the reconciliation check.
  await page.getByRole('button', { name: 'Drill down into JOB-1' }).click();
  const dd = page.getByRole('dialog');
  await expect(dd.getByText('Reconciled')).toBeVisible();
  await expect(dd.getByRole('cell', { name: 'JOB-1', exact: true })).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/drilldown'))?.body).toMatchObject({ customerId: 'cust-1' });
  await dd.getByRole('button', { name: 'Close dialog' }).click();

  // Export: formats come from the API (JSON is the screen itself); the file is downloaded as a blob.
  await expect(page.getByRole('button', { name: 'Export JSON' })).toHaveCount(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('RPT-OPS-JOB-REGISTER-20261210.csv');
  expect(state.posts.some((p) => p.url.endsWith('/export?format=CSV'))).toBe(true);
  await page.getByRole('button', { name: 'Queue large export' }).click();
  await expect(page.getByText('Large CSV export queued')).toBeVisible();

  // Saved filters: save as default, re-open applies it, delete with confirmation.
  await page.getByRole('button', { name: 'Save filters' }).click();
  const sd = page.getByRole('dialog');
  await sd.getByRole('textbox', { name: 'Name' }).fill('Acme this month');
  await sd.getByRole('checkbox', { name: 'Use these filters when I open this report' }).check();
  await sd.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Filters saved as “Acme this month”')).toBeVisible();
  const put = state.posts.find((p) => p.url.endsWith('/saved-filters'));
  expect(put?.body).toMatchObject({
    reportCode: 'RPT-OPS-JOB-REGISTER',
    filterName: 'Acme this month',
    isDefault: true,
  });
  expect(JSON.parse(String((put?.body as Record<string, unknown>).filterPayloadJson))).toEqual({
    FromDate: '2026-12-09',
    ToDate: '2026-12-10',
    CustomerId: 'cust-1',
  });
  await page.reload();
  await expect(page.getByLabel('From', { exact: true })).toHaveValue('2026-12-09');
  await page.getByLabel('Saved filters').selectOption({ label: 'Acme this month (default)' });
  await page.getByRole('button', { name: 'Delete saved filter' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('“Acme this month” deleted')).toBeVisible();
  expect(state.posts.some((p) => p.url === '/api/v1/reports/saved-filters/sf-1')).toBe(true);
  expect(state.posts.some((p) => /\/post$|\/reverse$/.test(p.url))).toBe(false);
});

test('schedules: list with runs, create a weekly schedule from the report', async ({ page }) => {
  const state = await mockApi(page, staff(FULL));
  seed(state);
  await signInReal(page);
  await page.goto('/reports/schedules');
  await expect(page.getByRole('heading', { level: 1, name: 'Scheduled reports' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Day 1 of each month at 07:00' })).toBeVisible();
  await page.getByRole('button', { name: 'View runs of Monthly job register' }).click();
  await expect(page.getByRole('dialog').getByRole('cell', { name: '42' })).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('dialog').getByRole('button', { name: 'Close dialog' }).click();

  await page.goto('/reports/RPT-OPS-JOB-REGISTER');
  await pick(page.getByRole('combobox', { name: 'Customer' }), { label: 'BETA · Beta Foods' });
  await page.getByRole('button', { name: 'Schedule this report' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('How often').selectOption('Weekly');
  await d.getByLabel('Day of the week').selectOption('Sunday');
  await d.getByLabel('Time').fill('06:30');
  await d.getByLabel('Report period').selectOption('PreviousWeek');
  await d.getByLabel('File format').selectOption('CSV');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await d.getByRole('button', { name: 'Create schedule' }).click();
  await expect(page.getByText('Schedule created')).toBeVisible();
  expect(state.posts.find((p) => p.url === '/api/v1/reports/schedules')?.body).toEqual({
    reportCode: 'RPT-OPS-JOB-REGISTER',
    name: 'Job register',
    filters: { customerId: 'cust-2' },
    periodMode: 'PreviousWeek',
    outputFormat: 'CSV',
    scheduleType: 'Weekly',
    scheduleExpression: 'WEEKLY:Sunday@06:30',
    timeZoneId: 'Asia/Dubai',
    audienceType: 'Internal',
  });
  await expect(page.getByRole('cell', { name: 'Every Sunday at 06:30' })).toBeVisible();
});

test('management exceptions and KPI definitions', async ({ page }) => {
  const state = await mockApi(page, staff(FULL));
  seed(state);
  await signInReal(page);
  await page.goto('/reports/exceptions');
  await expect(page.getByRole('heading', { level: 1, name: 'Management exceptions' })).toBeVisible();
  await expect(page.getByText('Not shown for your access: Finance.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'JOB-9' })).toHaveAttribute('href', /\/ops\/jobs\/job-9$/);
  // A record without a live screen is not a link.
  await expect(page.getByRole('link', { name: 'POD' })).toHaveCount(0);
  await page.getByRole('tab', { name: /Medium/ }).click();
  await expect(page.getByText('Unverified Completed Job')).toHaveCount(0);
  await expect(page.getByText('Stuck Portal Submission')).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.goto('/reports/kpis');
  await expect(page.getByRole('heading', { level: 3, name: 'Open jobs' })).toBeVisible();
  await expect(page.getByText('Lower is better')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Detail: Job register' })).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);
});

test('dashboards: executive KPIs and chart, restricted figures in words, preferences saved', async ({
  page,
}) => {
  const state = await mockApi(page, staff(FULL));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await expect(page.getByRole('heading', { name: 'This month at a glance' })).toBeVisible();
  await expect(page.getByText('Open jobs').first()).toBeVisible();
  await page.getByRole('link', { name: 'Executive dashboard' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Executive Dashboard' })).toBeVisible();
  await expect(page.getByText('No access')).toBeVisible();
  await expect(page.getByText('Not available')).toBeVisible();
  await expect(
    page.getByText(
      'Some sections are not included for your access: Financial. Ask your administrator if you need them.',
    ),
  ).toBeVisible();
  await expect(page.getByRole('img', { name: 'Job Status Distribution' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Details of Open jobs' })).toHaveAttribute(
    'href',
    /\/reports\/RPT-OPS-JOB-REGISTER$/,
  );
  await expect(
    page.getByRole('navigation', { name: 'Dashboards' }).getByRole('link', { name: 'Operations' }),
  ).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByLabel('Period', { exact: true }).selectOption('YearToDate');
  await expect.poll(() => state.reporting!.dashboardRequests.at(-1)?.fromDate).toMatch(/-01-01$/);

  await page.getByRole('button', { name: 'Customise' }).click();
  const d = page.getByRole('dialog');
  await d.getByRole('checkbox', { name: 'Gross margin' }).uncheck();
  await d.getByLabel('Default comparison').selectOption('PreviousYear');
  await d.getByRole('button', { name: 'Save preferences' }).click();
  await expect(page.getByText('Dashboard preferences saved')).toBeVisible();
  const saved = state.posts.find((p) => p.url === '/api/v1/dashboards/preferences')?.body as Record<
    string,
    unknown
  >;
  expect(saved).toMatchObject({
    dashboardCode: 'EXECUTIVE',
    preferredDateRangePreset: 'YearToDate',
    preferredComparisonPreset: 'PreviousYear',
  });
  expect(JSON.parse(String(saved.layoutConfigJson))).toEqual({ hiddenKpis: ['KPI-FIN-MARGIN'] });
  await expect(page.getByText('Gross margin')).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('Compare with')).toHaveValue('PreviousYear');
  await expect(page.getByText('Gross margin')).toHaveCount(0);
});

test('without reporting permissions: no menu entries, screens and dashboards denied', async ({ page }) => {
  const state = await mockApi(page, staff(['dashboards.operations.view']));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await expect(page.getByRole('heading', { name: 'This month at a glance' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Reports', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Executive dashboard' })).toHaveCount(0);
  await page.goto('/reports');
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
  await page.goto('/reports/exceptions');
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
  await page.goto('/dashboards/executive');
  await expect(page.getByText('You do not have access to this dashboard')).toBeVisible();
  expect(state.reporting!.dashboardRequests).toHaveLength(0);
  await page.goto('/dashboards/operations');
  await expect(page.getByRole('heading', { level: 1, name: 'Executive Dashboard' })).toBeVisible();
});

test('a report the user may not run is shown but cannot be run', async ({ page }) => {
  const state = await mockApi(page, staff(['reports.catalogue.view']));
  seed(state);
  await signInReal(page);
  await page.goto('/reports');
  await expect(page.getByText('No access').first()).toBeVisible();
  await page.goto('/reports/RPT-OPS-JOB-REGISTER');
  await expect(page.getByText('You do not have access to this report')).toBeVisible();
  expect(state.posts.some((p) => p.url.endsWith('/execute'))).toBe(false);
});
