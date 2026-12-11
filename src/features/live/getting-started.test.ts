import { describe, expect, it } from 'vitest';
import { activeBankAccounts, setupProgress, setupSteps, type Readiness } from './getting-started';

const base: Readiness = {
  checkedAtUtc: '2026-12-10T08:00:00Z',
  counts: {
    activeUsers: 3,
    activeRoles: 2,
    activeCustomers: 5,
    activeVendors: 0,
    activeServices: '4',
    activeVatRates: 1,
    activeNumberingSeries: 0,
    chartOfAccounts: 120,
  },
  steps: [{ key: 'company_profile', status: 'Completed' }],
  restrictedCategories: [],
};

describe('setupSteps', () => {
  it('derives done / to do from the readiness counts', () => {
    const s = Object.fromEntries(setupSteps(base, 2).map((x) => [x.key, x.state]));
    expect(s).toEqual({
      company: 'done',
      users: 'done',
      parties: 'todo', // no vendors yet
      services: 'done', // numeric string count
      tax: 'done',
      numbering: 'todo',
      bank: 'done',
      coa: 'done',
    });
  });

  it('hides steps in restricted categories instead of calling them not done', () => {
    const steps = setupSteps({ ...base, restrictedCategories: ['Finance', 'Operations'] }, undefined);
    const s = Object.fromEntries(steps.map((x) => [x.key, x.state]));
    expect(s.coa).toBe('hidden');
    expect(s.parties).toBe('hidden');
    expect(s.services).toBe('hidden');
    expect(s.bank).toBe('hidden');
    expect(s.tax).toBe('done');
  });

  it('treats a single (administrator) user as "invite your team" still to do', () => {
    const s = setupSteps({ ...base, counts: { ...base.counts, activeUsers: 1 } }, 0);
    expect(s.find((x) => x.key === 'users')?.state).toBe('todo');
    expect(s.find((x) => x.key === 'bank')?.state).toBe('todo');
  });
});

describe('setupProgress', () => {
  it('counts only visible steps', () => {
    const steps = setupSteps({ ...base, restrictedCategories: ['Finance'] }, undefined);
    expect(setupProgress(steps)).toEqual({ done: 4, total: 6, percent: 67 });
  });
  it('has no percentage when nothing is visible', () => {
    expect(setupProgress([])).toEqual({ done: 0, total: 0, percent: undefined });
  });
});

describe('activeBankAccounts', () => {
  it('reads plain arrays and paged envelopes, ignoring inactive rows', () => {
    expect(activeBankAccounts([{ isActive: true }, { isActive: false }, {}])).toBe(2);
    expect(activeBankAccounts({ items: [{ isActive: true }] })).toBe(1);
    expect(activeBankAccounts(null)).toBe(0);
  });
});
