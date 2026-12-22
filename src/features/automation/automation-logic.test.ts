import { describe, expect, it } from 'vitest';
import {
  buildExpression,
  catalogueBlocker,
  outboxCanRetry,
  outboxEventLabel,
  describeSchedule,
  formatDuration,
  isFinanceHandler,
  runNowBlocker,
  schedulable,
} from './automation-api';

const job = (handlerKey: string, extra: Partial<{ isActive: boolean; isSystemOnly: boolean }> = {}) => ({
  handlerKey,
  isActive: true,
  isSystemOnly: false,
  ...extra,
});

describe('finance guard', () => {
  it('treats billing and unknown handlers as finance', () => {
    expect(isFinanceHandler('billing.recurring')).toBe(true);
    expect(isFinanceHandler('BILLING.warehouse_storage')).toBe(true);
    expect(isFinanceHandler('something.new')).toBe(true);
    expect(isFinanceHandler(undefined)).toBe(true);
    expect(isFinanceHandler('reminders.workflow_alerts')).toBe(false);
  });
  it('offers run now only for safe, payload-free, user-startable jobs', () => {
    expect(runNowBlocker(job('billing.recurring'))).toMatch(/billing/i);
    expect(runNowBlocker(job('reports.export_async'))).toMatch(/own screen/);
    expect(runNowBlocker(job('outbox.dispatch', { isSystemOnly: true }))).toMatch(/system/);
    expect(runNowBlocker(job('outbox.dispatch', { isActive: false }))).toMatch(/off/);
    expect(runNowBlocker(job('reminders.workflow_alerts'))).toBeUndefined();
    expect(schedulable(job('maintenance.retention_cleanup'))).toBe(true);
    expect(schedulable(job('billing.handling_events'))).toBe(false);
  });
});

describe('schedule expressions', () => {
  it('builds the server formats', () => {
    expect(buildExpression({ type: 'Daily', time: '06:30' })).toEqual({ expression: 'DAILY:06:30' });
    expect(buildExpression({ type: 'Weekly', weekday: 'Monday', time: '08:00' })).toEqual({
      expression: 'WEEKLY:Monday@08:00',
    });
    expect(buildExpression({ type: 'Monthly', day: 'END', time: '23:00' })).toEqual({
      expression: 'MONTHLY:END@23:00',
    });
    expect(buildExpression({ type: 'Interval', minutes: '15' })).toEqual({ expression: 'INTERVAL:15' });
    // Dubai is UTC+4: 10:00 local is 06:00 UTC.
    expect(buildExpression({ type: 'OneTime', at: '2026-12-10T10:00' })).toEqual({
      expression: 'ONCE:2026-12-10T06:00:00Z',
    });
  });
  it('rejects incomplete input with a plain message', () => {
    expect(buildExpression({ type: 'Daily', time: '25:00' }).error).toBe('Choose the time.');
    expect(buildExpression({ type: 'Interval', minutes: '0' }).error).toMatch(/minutes/);
    expect(buildExpression({ type: 'Monthly', day: '32', time: '01:00' }).error).toMatch(/day of the month/);
  });
  it('describes schedules in plain English', () => {
    expect(describeSchedule('Daily', 'DAILY:06:00')).toBe('Every day at 06:00');
    expect(describeSchedule('Weekly', 'WEEKLY:Friday@09:15')).toBe('Every Friday at 09:15');
    expect(describeSchedule('Monthly', 'MONTHLY:1@02:00')).toBe('Every month on the 1st at 02:00');
    expect(describeSchedule('Monthly', 'MONTHLY:END@23:00')).toBe('Last day of every month at 23:00');
    expect(describeSchedule('Interval', 'INTERVAL:120')).toBe('Every 2 hours');
    expect(describeSchedule('Interval', 'INTERVAL:15')).toBe('Every 15 minutes');
  });
  it('formats durations', () => {
    expect(formatDuration(850)).toBe('850 ms');
    expect(formatDuration(42_000)).toBe('42 s');
    expect(formatDuration(65_000)).toBe('1 min 5 s');
    expect(formatDuration(null)).toBe('—');
  });
});

describe('DELTA-1221 automation (BE-086 / BE-088)', () => {
  const item = {
    handlerKey: 'reminders.workflow_alerts',
    displayName: 'Workflow Reminders',
    category: 'Notifications',
    requiredPermission: 'automation.jobs.run',
    affectsFinance: false,
    requiresExplicitApproval: false,
    isEnabledInConfiguration: true,
    payloadSchemaDescription: '{}',
    supportedSourceResourceType: null,
  };
  it('blocks handlers the catalogue marks as finance, approval-only or switched off', () => {
    expect(catalogueBlocker(item)).toBeUndefined();
    expect(catalogueBlocker({ ...item, affectsFinance: true })).toMatch(/billing workbench/);
    expect(catalogueBlocker({ ...item, isEnabledInConfiguration: false })).toMatch(/switched off/);
    expect(catalogueBlocker({ ...item, requiresExplicitApproval: true })).toMatch(/approval/);
  });
  it('offers outbox retry only for failed or parked messages', () => {
    expect(outboxCanRetry('Failed')).toBe(true);
    expect(outboxCanRetry('DeadLettered')).toBe(true);
    expect(outboxCanRetry('Processed')).toBe(false);
    expect(outboxCanRetry('Processing')).toBe(false);
  });
  it('labels outbox events in plain words', () => {
    expect(outboxEventLabel('portal.invitation.deliver')).toBe('Portal invitation email');
    expect(outboxEventLabel('SomethingNew')).toBe('Something New');
  });
});
