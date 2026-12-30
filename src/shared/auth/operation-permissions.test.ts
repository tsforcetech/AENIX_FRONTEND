import type { ActorType, SessionPrincipal } from '@/shared/auth/session';
import {
  CONTRACT_OPERATION_COUNT,
  CONTRACT_PERMISSION_CODES,
  canCall,
  canCallBranch,
  conditionalRule,
  expectedGate,
  gateMismatch,
  operationPermission,
} from './operation-permissions';

const p = (permissions: string[], actorType: ActorType = 'staff'): SessionPrincipal => ({
  userId: 'u',
  displayName: 'U',
  email: 'u@example.com',
  role: 'r',
  actorType,
  permissions,
  prototype: false,
});

const LOOKUP = '/api/v1/pricing/rate-lookup';

describe('operation permissions (generated from the contract x-permission)', () => {
  it('covers every contract operation and names the published codes', () => {
    expect(CONTRACT_OPERATION_COUNT).toBeGreaterThanOrEqual(1136);
    expect(CONTRACT_PERMISSION_CODES.has('pricing.buying_rate.view')).toBe(true);
    expect(CONTRACT_PERMISSION_CODES.has('pricing.buyingrate.view')).toBe(false);
    expect(operationPermission('GET', '/api/v1/commercial/quotations')).toMatchObject({
      required: ['commercial.quotation.view'],
      anyOf: [],
    });
  });

  it('needs ALL required codes', () => {
    const path = '/api/v1/commercial/sales-orders/from-quotation';
    const op = operationPermission('POST', path)!;
    expect(op.required.length).toBeGreaterThan(1);
    expect(canCall(p([...op.required]), 'POST', path)).toBe(true);
    expect(canCall(p(op.required.slice(1)), 'POST', path)).toBe(false);
  });

  it('needs ANY anyOf code when anyOf is published', () => {
    expect(canCall(p(['pricing.override']), 'GET', '/api/v1/pricing/overrides')).toBe(true);
    expect(canCall(p(['pricing.selling_rate.view']), 'GET', '/api/v1/pricing/overrides')).toBe(true);
    expect(canCall(p(['pricing.override.approve']), 'GET', '/api/v1/pricing/overrides')).toBe(false);
    expect(canCall(p([]), 'GET', '/api/v1/pricing/overrides')).toBe(false);
  });

  it('never treats an empty required list as anonymous', () => {
    const path = '/api/v1/identity/permissions';
    expect(operationPermission('GET', path)).toMatchObject({ required: [], anyOf: [] });
    expect(canCall(undefined, 'GET', path)).toBe(false);
    expect(canCall(p([]), 'GET', path)).toBe(true);
  });

  it('denies unknown operations and portal-only operations for other actors', () => {
    expect(canCall(p(['*']), 'GET', '/api/v1/not-in-contract')).toBe(false);
    expect(canCall(p(['*']), 'DELETE', '/api/v1/commercial/quotations')).toBe(false);
    const portal = '/api/v1/portal/customer/warehouse/damage-report';
    expect(operationPermission('GET', portal)?.authMode).toBe('PortalCustomer');
    expect(canCall(p(['portal.customer.warehouse.view']), 'GET', portal)).toBe(false);
    expect(canCall(p(['portal.customer.warehouse.view'], 'customer'), 'GET', portal)).toBe(true);
  });

  it('keeps wildcard rules of hasPermission', () => {
    expect(canCall(p(['*']), 'GET', '/api/v1/commercial/quotations')).toBe(true);
    expect(canCall(p(['commercial.*']), 'GET', '/api/v1/commercial/quotations')).toBe(true);
    expect(canCall(p(['finance.*']), 'GET', '/api/v1/commercial/quotations')).toBe(false);
  });
});

describe('rate lookup branches (conditionalRules)', () => {
  it('route accepts any of the five codes', () => {
    for (const code of [
      'pricing.buying_rate.view',
      'pricing.selling_rate.view',
      'pricing.price_list.view',
      'commercial.quotation.manage',
      'commercial.quotation.view',
    ]) {
      expect(canCall(p([code]), 'POST', LOOKUP)).toBe(true);
      expect(canCall(p([code]), 'GET', LOOKUP)).toBe(true);
    }
    expect(canCall(p(['pricing.history.view']), 'POST', LOOKUP)).toBe(false);
  });

  it('Buying needs pricing.buying_rate.view; Selling needs one of four; rateType is case-insensitive', () => {
    const buyer = p(['pricing.buying_rate.view']);
    const seller = p(['commercial.quotation.view']);
    expect(canCallBranch(buyer, 'POST', LOOKUP, 'Buying')).toBe(true);
    expect(canCallBranch(buyer, 'POST', LOOKUP, 'buying')).toBe(true);
    expect(canCallBranch(buyer, 'POST', LOOKUP, 'Selling')).toBe(false);
    expect(canCallBranch(seller, 'POST', LOOKUP, 'SELLING')).toBe(true);
    expect(canCallBranch(seller, 'POST', LOOKUP, 'Buying')).toBe(false);
    for (const code of [
      'pricing.selling_rate.view',
      'pricing.price_list.view',
      'commercial.quotation.manage',
    ])
      expect(canCallBranch(p([code]), 'GET', LOOKUP, 'selling')).toBe(true);
  });

  it('an unknown branch value or the field name is not a branch', () => {
    expect(conditionalRule('POST', LOOKUP, 'rateType')).toBeUndefined();
    expect(canCallBranch(p(['*']), 'POST', LOOKUP, 'Other')).toBe(false);
    expect(
      conditionalRule('POST', '/api/v1/operations/exceptions/{exceptionId}/resolve', 'Billing'),
    ).toMatchObject({ required: ['operations.billing.exception_manage'] });
  });
});

describe('expectedGate / gateMismatch', () => {
  it('one operation: its required code or its anyOf', () => {
    expect(expectedGate(['GET /api/v1/commercial/quotations'])).toEqual({
      permission: 'commercial.quotation.view',
    });
    expect(expectedGate(['GET /api/v1/pricing/overrides'])).toEqual({
      anyPermission: ['pricing.override', 'pricing.selling_rate.view'],
    });
  });

  it('several operations: any of them; ALL of several codes cannot be a menu gate', () => {
    expect(
      expectedGate([
        'GET /api/v1/accounts/reports/ap-aging',
        'GET /api/v1/accounts/reports/completed-uninvoiced',
      ]),
    ).toEqual({ anyPermission: ['finance.ap.view', 'finance.ap_settlement.view'] });
    expect(expectedGate(['POST /api/v1/commercial/sales-orders/from-quotation'])).toMatch(/needs ALL/);
    expect(expectedGate(['GET /api/v1/nope'])).toMatch(/not in the contract/);
  });

  it('reports wrong codes and ALL-vs-ANY mistakes', () => {
    expect(
      gateMismatch({ permission: 'commercial.quotation.view' }, ['GET /api/v1/commercial/quotations']),
    ).toBe('');
    expect(gateMismatch({ permission: 'pricing.price_list.view' }, [`POST ${LOOKUP}`])).toMatch(
      /needs any of/,
    );
    expect(
      gateMismatch({ permission: 'pricing.override', anyPermission: ['pricing.selling_rate.view'] }, [
        'GET /api/v1/pricing/overrides',
      ]),
    ).toMatch(/both/);
  });
});
