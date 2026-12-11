import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState } from './mock-api';

/** FE-INT-07-A: notification bell, inbox, preferences, notification admin and the automation monitor. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const staff = (permissions: string[]) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions,
});

const NOTIF_ALL = [
  'notifications.view',
  'notifications.manage',
  'notifications.templates.view',
  'notifications.templates.manage',
  'notifications.deliveries.view',
  'notifications.deliveries.reconcile',
];
const AUTO_ALL = [
  'automation.dashboard.view',
  'automation.health.view',
  'automation.jobs.view',
  'automation.jobs.manage',
  'automation.jobs.run',
  'automation.schedules.view',
  'automation.schedules.manage',
  'automation.schedules.resolve_misfire',
  'automation.executions.view',
  'automation.executions.retry',
  'automation.executions.cancel',
  'automation.dead_letters.view',
];

const note = (id: string, extra: Record<string, unknown>) => ({
  id,
  notificationType: 'ScheduledReportReady',
  category: 'Reporting',
  relatedResourceType: null,
  relatedResourceId: null,
  title: 'Report ready',
  message: 'Your report is ready.',
  priority: 'Normal',
  actionTarget: null,
  isRead: false,
  readAtUtc: null,
  expiresAtUtc: null,
  createdAtUtc: '2026-12-10T06:00:00Z',
  ...extra,
});
const job = (id: string, jobCode: string, jobName: string, handlerKey: string, extra = {}) => ({
  id,
  jobCode,
  jobName,
  category: 'Operations',
  handlerKey,
  description: null,
  isActive: true,
  isSystemOnly: false,
  maxAttempts: 5,
  priority: 100,
  misfirePolicy: 'RunOnce',
  updatedAtUtc: '2026-12-01T00:00:00Z',
  ...extra,
});
const exe = (id: string, jobCode: string, handlerKey: string, status: string, extra = {}) => ({
  id,
  jobCode,
  handlerKey,
  scheduleId: null,
  status,
  attemptCount: 1,
  maxAttempts: 5,
  executionIdentityType: 'SystemAutomation',
  resultSummary: null,
  failureCategory: null,
  lastError: null,
  availableAtUtc: '2026-12-10T04:00:00Z',
  createdAtUtc: '2026-12-10T04:00:00Z',
  startedAtUtc: '2026-12-10T04:00:05Z',
  completedAtUtc: null,
  ...extra,
});

function seed(s: MockState) {
  s.notifAuto = {
    queries: [],
    notifications: [
      note('n-1', {
        title: 'Quotation expiring',
        message: 'QT-1 expires in 3 days.',
        category: 'Workflow',
        actionTarget: '/notifications/preferences',
      }),
      note('n-2', { actionTarget: '/api/v1/documents/artifacts/a1/download' }),
      note('n-3', { title: 'Old message', isRead: true, readAtUtc: '2026-12-09T06:00:00Z' }),
    ],
    preferences: [
      {
        id: 'p-1',
        category: 'Security',
        channel: 'Internal',
        isEnabled: true,
        isMandatory: true,
        language: 'en',
        quietHoursStart: null,
        quietHoursEnd: null,
        updatedAtUtc: '2026-12-01T00:00:00Z',
      },
    ],
    templates: [
      {
        id: 'tpl-1',
        templateCode: 'QUOTE_EXPIRING',
        category: 'Workflow',
        channel: 'Email',
        audience: 'Internal',
        language: 'en',
        subjectTemplate: 'Quotation {{quotationNumber}} expiring',
        bodyTemplate: 'Hello {{name}}, quotation {{quotationNumber}} expires soon.',
        allowedVariablesJson: '["name","quotationNumber"]',
        versionNumber: 1,
        isActive: true,
        createdAtUtc: '2026-12-01T00:00:00Z',
        updatedAtUtc: '2026-12-01T00:00:00Z',
      },
    ],
    rules: [],
    deliveries: [
      {
        id: 'd-1',
        channel: 'Email',
        providerCode: 'Smtp',
        recipientAddress: 'ops@example.com',
        templateCode: 'QUOTE_EXPIRING',
        subject: 'Quotation QT-1 expiring',
        safeSummary: 'Expiry reminder',
        sourceEntityType: null,
        deliveryStatus: 'Ambiguous',
        providerReference: null,
        attemptCount: 1,
        lastError: null,
        createdAtUtc: '2026-12-10T05:00:00Z',
        lastAttemptAtUtc: '2026-12-10T05:00:01Z',
        completedAtUtc: null,
        reconciledAtUtc: null,
        reconciliationNotes: null,
        encryptedBody: 'SECRET-CIPHERTEXT',
      },
    ],
    jobs: [
      job('j-1', 'REMINDERS', 'Workflow reminders', 'reminders.workflow_alerts'),
      job('j-2', 'RECURRING-BILL', 'Monthly billing', 'billing.recurring'),
      job('j-3', 'EXPORTS', 'Report exports', 'reports.export_async'),
    ],
    schedules: [
      {
        id: 's-1',
        jobDefinitionId: 'j-1',
        scheduleName: 'Morning reminders',
        scheduleType: 'Daily',
        scheduleExpression: 'DAILY:07:00',
        timeZoneId: 'Asia/Dubai',
        nextExecutionUtc: '2026-12-11T03:00:00Z',
        lastExecutedAtUtc: '2026-12-10T03:00:00Z',
        misfirePolicy: 'ManualIntervention',
        status: 'Active',
      },
      {
        id: 's-2',
        jobDefinitionId: 'j-2',
        scheduleName: 'Month-end billing',
        scheduleType: 'Monthly',
        scheduleExpression: 'MONTHLY:END@23:00',
        timeZoneId: 'Asia/Dubai',
        nextExecutionUtc: '2026-12-31T19:00:00Z',
        lastExecutedAtUtc: null,
        misfirePolicy: 'ManualIntervention',
        status: 'Active',
      },
    ],
    executions: [
      exe('e-1', 'REMINDERS', 'reminders.workflow_alerts', 'Failed', {
        failureCategory: 'NetworkTimeout',
        lastError: 'Timed out',
      }),
      exe('e-2', 'RECURRING-BILL', 'billing.recurring', 'Failed', { lastError: 'Policy' }),
      exe('e-3', 'REMINDERS', 'reminders.workflow_alerts', 'Queued', { attemptCount: 0, startedAtUtc: null }),
    ],
    attempts: [
      {
        id: 'a-1',
        workItemId: 'e-1',
        attemptNumber: 1,
        workerCode: 'worker-01',
        status: 'Failed',
        failureCategory: 'NetworkTimeout',
        errorMessage: 'Timed out talking to mail server',
        startedAtUtc: '2026-12-10T04:00:05Z',
        completedAtUtc: '2026-12-10T04:00:47Z',
        durationMs: 42000,
      },
    ],
    misfires: [
      {
        id: 'm-1',
        scheduleId: 's-1',
        occurrenceUtc: '2026-12-09T03:00:00Z',
        status: 'PendingIntervention',
        resolvedAtUtc: null,
        resolutionNotes: null,
        createdAtUtc: '2026-12-09T03:05:00Z',
      },
      {
        id: 'm-2',
        scheduleId: 's-2',
        occurrenceUtc: '2026-11-30T19:00:00Z',
        status: 'PendingIntervention',
        resolvedAtUtc: null,
        resolutionNotes: null,
        createdAtUtc: '2026-11-30T19:05:00Z',
      },
    ],
    deadLetters: [
      {
        id: 'dl-1',
        workItemId: 'e-9',
        jobCode: 'REMINDERS',
        handlerKey: 'reminders.workflow_alerts',
        failureCategory: 'MissingConfiguration',
        diagnosticSummary: 'No email sender configured',
        attemptCount: 5,
        status: 'Open',
        resolutionNotes: null,
        createdAtUtc: '2026-12-08T03:00:00Z',
        resolvedAtUtc: null,
      },
      {
        id: 'dl-2',
        workItemId: 'e-8',
        jobCode: 'RECURRING-BILL',
        handlerKey: 'billing.recurring',
        failureCategory: 'UnapprovedFinancialPolicy',
        diagnosticSummary: 'Proration policy not approved',
        attemptCount: 1,
        status: 'Open',
        resolutionNotes: null,
        createdAtUtc: '2026-12-08T03:00:00Z',
        resolvedAtUtc: null,
      },
    ],
    workers: [
      {
        id: 'w-1',
        workerCode: 'worker-01',
        machineName: 'app-01',
        status: 'Active',
        lastHeartbeatUtc: '2026-12-10T08:00:00Z',
        startedAtUtc: '2026-12-09T00:00:00Z',
        stoppedAtUtc: null,
        activeJobCount: 1,
        maxConcurrency: 4,
      },
    ],
    health: {
      overallStatus: 'Degraded',
      sqlConnected: true,
      queueAccessible: true,
      activeWorkers: 1,
      staleWorkers: 0,
      queuedCount: 1,
      runningCount: 0,
      retryScheduledCount: 0,
      deadLetterCount: 2,
      outboxPendingCount: 3,
      oldestPendingAgeSeconds: 125,
      subsystems: {
        SqlConnectivity: 'Healthy',
        JobQueue: 'BacklogWarning',
        EmailProvider: 'UnconfiguredOptional',
      },
      checkedAtUtc: '2026-12-10T08:00:00Z',
    },
  };
}

const noFinance = (state: MockState) => {
  const urls = state.posts.map((p) => p.url);
  expect(urls.some((u) => /\/post$|\/reverse$|RECURRING-BILL|e-2\/retry|dl-2\/retry/.test(u))).toBe(false);
  expect(urls.some((u) => /\/billing\//.test(u))).toBe(false);
};

test('bell and inbox: unread count, latest list, mark read, mark all, open related screen', async ({
  page,
}) => {
  const state = await mockApi(page, staff(NOTIF_ALL));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  const bell = page.getByRole('button', { name: 'Notifications, 2 unread' });
  await expect(bell).toBeVisible();
  await expect(page.getByTestId('unread-badge')).toHaveText('2');
  await bell.click();
  const pop = page.getByRole('dialog', { name: 'Latest notifications' });
  await expect(pop.getByText('Quotation expiring')).toBeVisible();
  await pop.getByRole('button', { name: 'Mark “Report ready” as read' }).click();
  await expect(page.getByRole('button', { name: 'Notifications, 1 unread' })).toBeVisible();
  expect(state.posts.at(-1)?.url).toBe('/api/v1/notifications/n-2/read');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await pop.getByRole('link', { name: 'View all notifications' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Notifications' })).toBeVisible();
  const list = page.getByRole('list', { name: 'Notifications' });
  await expect(list.getByText('Old message')).toBeVisible();
  // A server download address is never offered as an in-app link; a connected screen is.
  await expect(page.getByRole('link', { name: 'Open Report ready' })).toHaveCount(0);
  await page.getByRole('tab', { name: /Unread/ }).click();
  await expect(list.getByText('Old message')).toHaveCount(0);
  expect(state.notifAuto!.queries.some((q) => q.includes('unreadOnly=true'))).toBe(true);
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(page.getByText('1 notification marked as read')).toBeVisible();
  await expect(page.getByText('No unread notifications')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();

  await page.getByRole('tab', { name: 'All' }).click();
  await page.getByRole('link', { name: 'Open Quotation expiring' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Notification preferences' })).toBeVisible();
});

test('preferences: per-kind channel switches, mandatory kinds locked, saved with the sticky bar', async ({
  page,
}) => {
  const state = await mockApi(page, staff(NOTIF_ALL));
  seed(state);
  await signInReal(page);
  await page.goto('/notifications/preferences');
  await expect(page.getByRole('heading', { level: 1, name: 'Notification preferences' })).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Security — In the app' })).toBeDisabled();
  await expect(page.getByRole('switch', { name: 'Security — In the app' })).toBeChecked();
  const email = page.getByRole('switch', { name: 'Reporting — Email' });
  await expect(email).toBeChecked();
  await email.uncheck({ force: true });
  await expect(page.getByText('1 change not saved yet')).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Save preferences' }).click();
  await expect(page.getByText('Notification preferences saved')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/notifications/preferences',
    body: { category: 'Reporting', channel: 'Email', isEnabled: false, language: 'en' },
  });
  await expect(page.getByText('All changes saved')).toBeVisible();
  await expect(email).not.toBeChecked();
});

test('preferences are read-only without the manage permission', async ({ page }) => {
  const state = await mockApi(page, staff(['notifications.view']));
  seed(state);
  await signInReal(page);
  await page.goto('/notifications/preferences');
  await expect(page.getByRole('switch', { name: 'Reporting — Email' })).toBeDisabled();
  await expect(page.getByText(/can see these settings but not change them/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save preferences' })).toHaveCount(0);
});

test('notification admin: templates with checks and preview, rules, delivery reconcile', async ({ page }) => {
  const state = await mockApi(page, staff(NOTIF_ALL));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('main').getByRole('link', { name: 'Notification set-up' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Notification set-up' })).toBeVisible();

  await page.getByRole('button', { name: 'Preview QUOTE_EXPIRING' }).click();
  const pd = page.getByRole('dialog');
  await pd.getByRole('textbox', { name: 'Sample name' }).fill('Amira');
  await pd.getByRole('textbox', { name: 'Sample quotation number' }).fill('QT-9');
  await pd.getByRole('button', { name: 'Show preview' }).click();
  await expect(pd.getByText('Quotation QT-9 expiring')).toBeVisible();
  await expect(pd.getByText('Hello Amira, quotation QT-9 expires soon.')).toBeVisible();
  await pd.getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('button', { name: 'New template' }).click();
  const td = page.getByRole('dialog');
  await td.getByRole('textbox', { name: 'Template code' }).fill('JOB_DONE');
  await td.getByRole('textbox', { name: 'Category' }).fill('Workflow');
  await td.getByRole('textbox', { name: 'Subject' }).fill('Job {{jobNumber}} done');
  await td.getByRole('textbox', { name: 'Message' }).fill('Job {{jobNumber}} for {{customer}} is complete.');
  await td.getByRole('textbox', { name: 'Fields that can be filled in' }).fill('jobNumber');
  await td.getByRole('button', { name: 'Create template' }).click();
  await expect(
    td.getByText('{{customer}} is used in the text but is not in the list of fields.'),
  ).toBeVisible();
  await td.getByRole('textbox', { name: 'Fields that can be filled in' }).fill('jobNumber, customer');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await td.getByRole('button', { name: 'Create template' }).click();
  await expect(page.getByText('Template created')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/notifications/templates',
    body: {
      templateCode: 'JOB_DONE',
      channel: 'Email',
      audience: 'Internal',
      allowedVariables: ['jobNumber', 'customer'],
    },
  });

  await page.getByRole('tab', { name: 'Rules' }).click();
  await expect(page.getByText('No rules yet')).toBeVisible();
  await page.getByRole('button', { name: 'New rule' }).click();
  const rd = page.getByRole('dialog');
  await rd.getByRole('textbox', { name: 'Rule code' }).fill('QUOTE_3D');
  await rd.getByRole('combobox', { name: 'Event' }).selectOption('ExpiringQuotation');
  await rd.getByRole('combobox', { name: 'Template' }).selectOption('QUOTE_EXPIRING');
  await rd.getByRole('textbox', { name: 'Sent to' }).fill('Sales manager');
  await rd.getByRole('textbox', { name: 'Days before expiry' }).fill('3');
  await rd.getByRole('button', { name: 'Create rule' }).click();
  await expect(page.getByText('Rule created')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/notifications/rules',
    body: {
      ruleCode: 'QUOTE_3D',
      eventType: 'ExpiringQuotation',
      thresholdValue: 3,
      timingMode: 'ImmediatePostCommit',
    },
  });
  await expect(page.getByRole('cell', { name: /QUOTE_3D/ }).first()).toBeVisible();

  await page.goto('/settings');
  await page.getByRole('main').getByRole('link', { name: 'Notification deliveries' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Notification deliveries' })).toBeVisible();
  await expect(page.getByText('SECRET-CIPHERTEXT')).toHaveCount(0);
  await page.getByRole('button', { name: 'Record outcome' }).click();
  const dd = page.getByRole('dialog');
  await dd.getByLabel('Outcome').selectOption('Delivered');
  await dd.getByRole('textbox', { name: 'Notes' }).fill('Provider confirmed by phone');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await dd.getByRole('button', { name: 'Record outcome' }).click();
  await expect(page.getByText('Delivery outcome recorded')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/notifications/deliveries/d-1/reconcile',
    body: { resolvedStatus: 'Delivered', notes: 'Provider confirmed by phone' },
  });
});

test('automation monitor: health, jobs, schedules, runs, missed runs, failed work — no finance runs', async ({
  page,
}) => {
  const state = await mockApi(page, staff(AUTO_ALL));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('main').getByRole('link', { name: 'Automation monitor' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Automation monitor' })).toBeVisible();
  await expect(page.getByText('Degraded')).toBeVisible();
  await expect(page.getByText('Backlog warning')).toBeVisible();
  await expect(page.getByRole('cell', { name: /worker-01/ })).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // Jobs: billing and payload jobs are not offered "Run now".
  await page.getByRole('tab', { name: 'Jobs' }).click();
  await expect(page.getByRole('button', { name: 'Run now: Monthly billing' })).toHaveCount(0);
  await expect(
    page.getByText('Billing jobs create charges and are started from the billing workbench.'),
  ).toBeVisible();
  await expect(
    page.getByText('This job needs a record to work on and is started from its own screen.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Run now: Workflow reminders' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Run now' }).click();
  await expect(page.getByText('Workflow reminders queued')).toBeVisible();
  expect(state.posts.at(-1)?.url).toBe('/api/v1/automation/jobs/REMINDERS/run');
  // Lands on the runs of that job.
  await expect(page.getByRole('tab', { name: 'Runs', selected: true })).toBeVisible();

  // Runs: attempts, retry (not for billing), cancel with confirmation.
  await page.getByLabel('Job', { exact: true }).selectOption('');
  await page
    .getByRole('row', { name: /Timed out/ })
    .getByRole('button', { name: 'Attempts of REMINDERS run' })
    .click();
  const ad = page.getByRole('dialog');
  await expect(ad.getByText('Timed out talking to mail server')).toBeVisible();
  await expect(ad.getByText('42 s')).toBeVisible();
  await ad.getByRole('button', { name: 'Close dialog' }).click();
  await expect(page.getByRole('button', { name: 'Retry RECURRING-BILL run' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry REMINDERS run' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Retry run' }).click();
  await expect(page.getByText('Run queued again')).toBeVisible();
  expect(state.posts.at(-1)?.url).toBe('/api/v1/automation/executions/e-1/retry');
  await page.getByRole('button', { name: 'Cancel REMINDERS run' }).first().click();
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel run' }).click();
  await expect(page.getByText('Run cancelled')).toBeVisible();

  // Schedules: plain-English times, create a weekly schedule, pause with confirmation.
  await page.getByRole('tab', { name: 'Schedules' }).click();
  await expect(page.getByText('Every day at 07:00')).toBeVisible();
  await expect(page.getByText('Last day of every month at 23:00')).toBeVisible();
  await page.getByRole('button', { name: 'New schedule' }).click();
  const sd = page.getByRole('dialog');
  await expect(sd.getByRole('combobox', { name: 'Job' }).locator('option')).toHaveText([
    'Choose…',
    'Workflow reminders (REMINDERS)',
  ]);
  await sd.getByRole('combobox', { name: 'Job' }).selectOption('j-1');
  await sd.getByRole('textbox', { name: 'Schedule name' }).fill('Sunday sweep');
  await sd.getByRole('combobox', { name: 'Repeats' }).selectOption('Weekly');
  await sd.getByRole('combobox', { name: 'Day of the week' }).selectOption('Sunday');
  await sd.getByLabel('Time').fill('05:30');
  await expect(sd.getByText('Runs: Every Sunday at 05:30')).toBeVisible();
  await sd.getByRole('button', { name: 'Create schedule' }).click();
  await expect(page.getByText('Schedule created')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/automation/schedules',
    body: {
      jobDefinitionId: 'j-1',
      scheduleType: 'Weekly',
      scheduleExpression: 'WEEKLY:Sunday@05:30',
      timeZoneId: 'Asia/Dubai',
    },
  });
  await page.getByRole('button', { name: 'Pause Morning reminders' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Pause schedule' }).click();
  await expect(page.getByText('Schedule paused')).toBeVisible();
  await page.getByRole('button', { name: 'Resume Morning reminders' }).click();
  await expect(page.getByText('Schedule resumed')).toBeVisible();

  // Missed runs: billing can only be skipped.
  await page.getByRole('tab', { name: 'Missed runs' }).click();
  await page
    .getByRole('row', { name: /Month-end billing/ })
    .getByRole('button', { name: 'Decide' })
    .click();
  const md = page.getByRole('dialog');
  await expect(md.getByText(/Billing runs can only be skipped here/)).toBeVisible();
  await expect(md.getByLabel('Decision').locator('option', { hasText: 'Run it now, once' })).toHaveCount(0);
  await md.getByRole('button', { name: 'Cancel' }).click();
  await page
    .getByRole('row', { name: /Morning reminders/ })
    .getByRole('button', { name: 'Decide' })
    .click();
  await page.getByRole('dialog').getByLabel('Decision').selectOption('Skip');
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm decision' }).click();
  await expect(page.getByText('Missed run resolved')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/automation/misfires/m-1/resolve',
    body: { action: 'Skip' },
  });

  // Failed work: retry the reminders one; billing is not offered.
  await page.getByRole('tab', { name: 'Failed work' }).click();
  await expect(page.getByRole('button', { name: 'Retry failed RECURRING-BILL' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry failed REMINDERS' }).click();
  const dd = page.getByRole('dialog');
  await dd.getByRole('textbox', { name: 'What was fixed (optional)' }).fill('Sender configured');
  await dd.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('Work queued again')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/automation/dead-letters/dl-1/retry',
    body: { resolutionNotes: 'Sender configured', updatedPayloadJson: null },
  });
  await expect((await axe(page).analyze()).violations).toEqual([]);
  noFinance(state);
});

test('denied: no bell, no admin menu and access denied without permissions', async ({ page }) => {
  const state = await mockApi(page, staff([]));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Notifications/ })).toHaveCount(0);
  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  const hub = page.getByRole('main');
  await expect(hub.getByRole('link', { name: 'Automation monitor' })).toHaveCount(0);
  await expect(hub.getByRole('link', { name: 'Notification set-up' })).toHaveCount(0);
  for (const p of [
    '/admin/automation',
    '/admin/notification-setup',
    '/admin/notification-deliveries',
    '/notifications',
  ]) {
    await page.goto(p);
    await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
  }
  expect(state.notifAuto!.queries).toEqual([]);
});

test('automation monitor shows only the sections the account may view', async ({ page }) => {
  const state = await mockApi(page, staff(['automation.dashboard.view']));
  seed(state);
  await signInReal(page);
  await page.goto('/admin/automation');
  await expect(page.getByRole('heading', { level: 1, name: 'Automation monitor' })).toBeVisible();
  await expect(page.getByRole('tab')).toHaveText(['Overview']);
  await expect(page.getByRole('cell', { name: /worker-01/ })).toBeVisible();
  await expect(page.getByText('Checking automation health…')).toHaveCount(0);
  expect(state.notifAuto!.queries.some((q) => q.startsWith('/api/v1/automation/health'))).toBe(false);
});
