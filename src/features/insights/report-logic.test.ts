import { describe, expect, it } from 'vitest';
import {
  dashboardEmptyState,
  restrictedNotice,
  cellValue,
  describeSchedule,
  filterSpecs,
  filterSpecsFor,
  missingRequired,
  rowRecordLink,
  fromPayload,
  frontendRoute,
  movementTone,
  parseLayout,
  presetRange,
  rowDrillValues,
  safeFileName,
  scheduleExpression,
  toNumber,
  toPayload,
  toRequest,
  validateFilters,
} from './report-logic';

describe('filterSpecs', () => {
  it('maps declared filters to pickers, dates first, and drops unknown id filters', () => {
    const { fields, skipped } = filterSpecs([
      'CustomerId',
      'Status',
      'FromDate',
      'ToDate',
      'MysteryId',
      'Extra',
    ]);
    expect(fields.map((f) => f.name)).toEqual(['FromDate', 'ToDate', 'CustomerId', 'Status', 'Extra']);
    expect(fields.find((f) => f.name === 'CustomerId')).toMatchObject({
      prop: 'customerId',
      lookup: 'customers',
    });
    expect(skipped).toEqual(['MysteryId']);
  });
});

describe('toRequest / validateFilters', () => {
  const { fields } = filterSpecs(['FromDate', 'ToDate', 'CustomerId', 'Status']);
  it('sends only filled, declared filters plus paging', () => {
    expect(
      toRequest({ FromDate: '2026-12-01', Status: ' ', VendorId: 'x', CustomerId: 'c1' }, fields, 2, 25),
    ).toEqual({
      fromDate: '2026-12-01',
      customerId: 'c1',
      page: 2,
      pageSize: 25,
    });
  });
  it('rejects a start after the end', () => {
    expect(validateFilters({ FromDate: '2026-12-09', ToDate: '2026-12-01' })).toBeTruthy();
    expect(validateFilters({ FromDate: '2026-12-01', ToDate: '2026-12-09' })).toBeUndefined();
  });
});

describe('saved filter payloads', () => {
  const { fields } = filterSpecs(['FromDate', 'CustomerId']);
  it('round-trips and ignores junk', () => {
    expect(fromPayload(toPayload({ FromDate: '2026-12-01', CustomerId: '' }), fields)).toEqual({
      FromDate: '2026-12-01',
    });
    expect(fromPayload('{"customerId":"c9","evil":"x","FromDate":5}', fields)).toEqual({ CustomerId: 'c9' });
    expect(fromPayload('not json', fields)).toEqual({});
    expect(fromPayload('[1]', fields)).toEqual({});
  });
});

describe('cells', () => {
  it('reads PascalCase or camelCase keys and parses numbers safely', () => {
    expect(cellValue({ Amount: 5 }, 'Amount')).toBe(5);
    expect(cellValue({ amount: 6 }, 'Amount')).toBe(6);
    expect(toNumber('12.50')).toBe(12.5);
    expect(toNumber('abc')).toBeNull();
    expect(toNumber(Number.NaN)).toBeNull();
  });
  it('offers row drill-down only when the row carries supported ids', () => {
    expect(rowDrillValues({ CustomerId: 'c1', Name: 'x' }, ['CustomerId', 'FromDate'])).toEqual({
      CustomerId: 'c1',
    });
    expect(rowDrillValues({ Name: 'x' }, ['CustomerId'])).toBeNull();
  });
});

describe('schedules', () => {
  it('builds server expressions', () => {
    expect(scheduleExpression({ type: 'Daily', time: '07:30' })).toBe('DAILY:07:30');
    expect(scheduleExpression({ type: 'Weekly', time: '07:30', weekday: 'Monday' })).toBe(
      'WEEKLY:Monday@07:30',
    );
    expect(scheduleExpression({ type: 'Monthly', time: '06:00', monthDay: 'END' })).toBe('MONTHLY:END@06:00');
    expect(scheduleExpression({ type: 'Monthly', time: '06:00', monthDay: '32' })).toBeUndefined();
    expect(scheduleExpression({ type: 'Daily', time: '7:3' })).toBeUndefined();
    expect(scheduleExpression({ type: 'OneTime', time: '', onceAt: '2026-12-20T08:00' })).toBe(
      'ONCE:2026-12-20T08:00',
    );
  });
  it('describes them in plain words', () => {
    expect(describeSchedule('Weekly', 'WEEKLY:Monday@07:30')).toBe('Every Monday at 07:30');
    expect(describeSchedule('Monthly', 'MONTHLY:END@06:00')).toBe('Last day of each month at 06:00');
    expect(describeSchedule('Daily', 'DAILY:07:30')).toBe('Every day at 07:30');
  });
});

describe('dashboards', () => {
  it('turns presets into calendar ranges', () => {
    expect(presetRange('CurrentMonth', '2026-12-10')).toEqual({
      fromDate: '2026-12-01',
      toDate: '2026-12-10',
    });
    expect(presetRange('PreviousMonth', '2026-03-10')).toEqual({
      fromDate: '2026-02-01',
      toDate: '2026-02-28',
    });
    expect(presetRange('PreviousMonth', '2026-01-10')).toEqual({
      fromDate: '2025-12-01',
      toDate: '2025-12-31',
    });
    expect(presetRange('YearToDate', '2026-12-10')).toEqual({ fromDate: '2026-01-01', toDate: '2026-12-10' });
  });
  it('parses layout defensively', () => {
    expect(parseLayout('{"hiddenKpis":["A",3]}')).toEqual({ hiddenKpis: ['A'] });
    expect(parseLayout('oops')).toEqual({ hiddenKpis: [] });
  });
  it('colours movement by favourable direction', () => {
    expect(movementTone('Up', 'Up')).toBe('good');
    expect(movementTone('Up', 'Down')).toBe('bad');
    expect(movementTone('Flat', 'Up')).toBe('neutral');
    expect(movementTone('Up', 'Neutral')).toBe('neutral');
  });
});

describe('routes and files', () => {
  it('maps known backend routes and refuses the rest', () => {
    expect(frontendRoute('/operations/jobs/abc-1')).toBe('/ops/jobs/abc-1');
    expect(frontendRoute('/reports/RPT-OPS-JOB-REGISTER')).toBe('/reports/RPT-OPS-JOB-REGISTER');
    expect(frontendRoute('/portal/admin/submissions/1')).toBeUndefined();
    expect(frontendRoute('//evil.example/x')).toBeUndefined();
    expect(frontendRoute('https://evil.example')).toBeUndefined();
  });
  it('sanitises download names', () => {
    expect(safeFileName('RPT-A-20261210.xlsx', 'x', 'application/octet-stream')).toBe('RPT-A-20261210.xlsx');
    expect(safeFileName('../../etc/pass wd.csv', 'x', 'text/csv')).toBe('pass-wd.csv');
    expect(safeFileName(undefined, 'RPT A', 'application/pdf')).toBe('RPT-A.pdf');
    expect(
      safeFileName(undefined, 'r', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
    ).toBe('r.xlsx');
  });
});

describe('dashboard empty states (FE-03)', () => {
  it('distinguishes hidden, restricted and no data', () => {
    expect(dashboardEmptyState({ total: 3, visible: 2, restricted: [] })).toBeUndefined();
    expect(dashboardEmptyState({ total: 3, visible: 0, restricted: [] })?.title).toBe(
      'All key figures are hidden',
    );
    expect(dashboardEmptyState({ total: 0, visible: 0, restricted: ['Financial'] })?.kind).toBe('denied');
    expect(dashboardEmptyState({ total: 0, visible: 0, restricted: [] })?.title).toBe(
      'No figures for this period yet',
    );
    expect(restrictedNotice([])).toBeUndefined();
    expect(restrictedNotice(['Financial'])).toMatch(
      /^Some sections are not included for your access: Financial\./,
    );
  });
});

describe('typed report filters and record links (BE-075)', () => {
  const def = {
    supportedFilters: ['FromDate', 'CustomerId', 'Status'],
    filterMetadata: [
      { name: 'FromDate', dataType: 'Date', required: true },
      { name: 'CustomerId', dataType: 'Guid', lookupEndpoint: '/api/v1/master/customers' },
      { name: 'Status', dataType: 'String', enumValues: ['Open', 'Closed'] },
      { name: 'SiteId', dataType: 'Guid' },
    ],
  };
  it('builds fields from metadata: picker, choice list, required date; unknown ids skipped', () => {
    const { fields, skipped } = filterSpecsFor(def);
    expect(fields.map((f) => [f.name, f.kind])).toEqual([
      ['FromDate', 'date'],
      ['CustomerId', 'lookup'],
      ['Status', 'choice'],
    ]);
    expect(fields[0]!.required).toBe(true);
    expect(fields[2]!.options).toEqual(['Open', 'Closed']);
    expect(skipped).toEqual(['SiteId']);
  });
  it('falls back to the name list without metadata', () => {
    expect(filterSpecsFor({ supportedFilters: ['ToDate'] }).fields[0]!.kind).toBe('date');
  });
  it('reports a missing required filter', () => {
    const { fields } = filterSpecsFor(def);
    expect(missingRequired({}, fields)).toMatch(/From/);
    expect(missingRequired({ FromDate: '2026-01-01' }, fields)).toBeUndefined();
  });
  it('opens the source record of a row by resource id', () => {
    expect(rowRecordLink({ resourceType: 'SalesOrder', resourceId: 's1' })).toEqual({
      to: '/crm/sales-orders/$id',
      params: { id: 's1' },
    });
    expect(rowRecordLink({ resourceType: 'Customer', resourceId: 'c1' })).toBeUndefined();
    expect(rowRecordLink({ Name: 'x' })).toBeUndefined();
  });
});
