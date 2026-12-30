import { describe, expect, it } from 'vitest';
import { proFormaListPath, proFormaRangeProblem, proFormaSource } from './pro-forma-list';

const none = { salesOrderId: null, contractId: null, jobId: null, customerProjectId: null };

describe('C3 pro-forma register', () => {
  it('sends only the filters set, with server paging and a clamped page size', () => {
    expect(proFormaListPath({ page: 1, pageSize: 25 })).toBe('/api/v1/accounts/pro-forma?page=1&pageSize=25');
    expect(
      proFormaListPath({
        customerId: 'c1',
        status: 'Issued',
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        search: ' PF-1 ',
        sortBy: 'grossAmount',
        sortDir: 'asc',
        page: 2,
        pageSize: 500,
      }),
    ).toBe(
      '/api/v1/accounts/pro-forma?customerId=c1&status=Issued&dateFrom=2026-12-01&dateTo=2026-12-31&search=PF-1&sortBy=grossAmount&sortDir=asc&page=2&pageSize=200',
    );
    // A direction alone is not sent; a sort without a direction is descending.
    expect(proFormaListPath({ sortDir: 'asc', page: 0, pageSize: 0 })).toBe(
      '/api/v1/accounts/pro-forma?page=1&pageSize=1',
    );
    expect(proFormaListPath({ sortBy: 'status', page: 1, pageSize: 25 })).toContain(
      'sortBy=status&sortDir=desc',
    );
  });

  it('checks the date range', () => {
    expect(proFormaRangeProblem('2026-12-10', '2026-12-01')).toBeTruthy();
    expect(proFormaRangeProblem('2026-12-01', '2026-12-01')).toBeFalsy();
    expect(proFormaRangeProblem('', '2026-12-01')).toBeFalsy();
  });

  it('never calls a pro-forma without a singular source unlinked', () => {
    expect(proFormaSource(none)).toBe('See detail');
    expect(proFormaSource({ ...none, salesOrderId: 's' })).toBe('Sales order');
    expect(proFormaSource({ ...none, contractId: 'c', jobId: 'j' })).toBe('Contract · Job');
    expect(proFormaSource({ ...none, customerProjectId: 'p' })).toBe('Project');
  });
});
