import { describe, expect, it } from 'vitest';
import {
  activeBankAccounts,
  prerequisiteLabel,
  serverChecks,
  serviceDescription,
  setupProgress,
  setupSteps,
  type Readiness,
} from './getting-started';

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

describe('v1.7 readiness detail (LIVE-026)', () => {
  it('shows ready / incomplete services and keeps the step done while some are ready', () => {
    const r: Readiness = {
      ...base,
      counts: { ...base.counts, activeServices: 7, readyServices: 6, incompleteServices: 1 },
    };
    const step = setupSteps(r, 1).find((x) => x.key === 'services')!;
    expect(step.state).toBe('done');
    expect(step.description).toMatch(/^6 of 7 active services ready to use; 1 incomplete\./);
    expect(serviceDescription({ activeServices: 2, readyServices: 0, incompleteServices: 2 })).toMatch(
      /^0 of 2/,
    );
    expect(
      setupSteps({ ...r, counts: { ...r.counts, readyServices: 0 } }, 1).find((x) => x.key === 'services')!
        .state,
    ).toBe('todo');
  });

  it('lists the server steps with readable missing prerequisites', () => {
    const checks = serverChecks({
      ...base,
      steps: [
        {
          key: 'capability_service_billing',
          status: 'Incomplete',
          label: 'Service Billing',
          missingPrerequisites: ['IncompleteServices (1/7)', 'ActiveVatRates'],
        },
        { key: 'company_profile', status: 'Completed', label: 'Company', missingPrerequisites: null },
      ],
    });
    expect(checks[0]).toMatchObject({
      label: 'Service Billing',
      status: 'Incomplete',
      missing: ['Incomplete services (1/7)', 'VAT rates'],
    });
    expect(checks[1]!.missing).toEqual([]);
    expect(prerequisiteLabel('ActiveCustomers')).toBe('Customers');
  });
});
