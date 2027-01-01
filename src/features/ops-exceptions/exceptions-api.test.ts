import { describe, expect, it } from 'vitest';
import { ProblemDetailsError } from '@/shared/api/problem-details';
import {
  canAssign,
  canResolveHere,
  domainLabel,
  isSourceWorkflowConflict,
  resolutionModeLabel,
  resolvePermission,
  resolveBody,
  resolvePath,
  resolveProblem,
  resolvedOnSource,
  sourceLink,
} from './exceptions-api';

describe('central exceptions (BE-039)', () => {
  it('links sources that have a screen, by resource id', () => {
    expect(sourceLink({ sourceResourceType: 'GoodsReceiptNote', sourceResourceId: 'g1' })).toEqual({
      to: '/ops/warehouse/grns/$id',
      params: { id: 'g1' },
    });
    expect(sourceLink({ sourceResourceType: 'Job', sourceResourceId: 'j1' })?.params).toEqual({
      jobId: 'j1',
    });
    expect(sourceLink({ sourceResourceType: 'Unknown', sourceResourceId: 'x' })).toBeUndefined();
    expect(sourceLink({ sourceResourceType: 'Job', sourceResourceId: null })).toBeUndefined();
  });
  it('assigns only open exceptions with a stamp', () => {
    expect(canAssign({ status: 'Open', concurrencyStamp: 's' })).toBe(true);
    expect(canAssign({ status: 'Resolved', concurrencyStamp: 's' })).toBe(false);
    expect(canAssign({ status: 'Open', concurrencyStamp: null })).toBe(false);
  });
  it('names domains in plain words', () => {
    expect(domainLabel('WarehouseInbound')).toBe('Warehouse receiving');
  });
  it('offers resolve only where the server allows it and the source permission is held', () => {
    const billing = {
      status: 'Open',
      concurrencyStamp: 's',
      sourceDomain: 'Billing',
      canResolveIndependently: true,
      resolutionMode: 'Independent',
    };
    const all = () => true;
    expect(canResolveHere(billing, all)).toBe(true);
    expect(canResolveHere(billing, (p) => p === 'operations.billing.exception_manage')).toBe(true);
    // The assign permission does not grant resolution.
    expect(canResolveHere(billing, (p) => p === 'operations.warehouse.discrepancy_resolve')).toBe(false);
    expect(canResolveHere({ ...billing, concurrencyStamp: null }, all)).toBe(false);
    expect(canResolveHere({ ...billing, status: 'Resolved', resolutionMode: 'AlreadyResolved' }, all)).toBe(
      false,
    );
    const grn = {
      ...billing,
      sourceDomain: 'WarehouseInbound',
      canResolveIndependently: false,
      resolutionMode: 'SourceWorkflowRequired',
    };
    expect(canResolveHere(grn, all)).toBe(false);
    expect(resolvedOnSource(grn)).toBe(true);
    expect(resolvedOnSource(billing)).toBe(false);
    expect(resolvedOnSource({ ...grn, status: 'Resolved' })).toBe(false);
    // An older server without the metadata: never resolve here, point to the source.
    expect(canResolveHere({ status: 'Open', concurrencyStamp: 's', sourceDomain: 'Billing' }, all)).toBe(
      false,
    );
  });
  it('needs a reason or notes and sends the stamp', () => {
    const f = { reason: '', resolutionNotes: '', evidenceReference: '' };
    expect(resolveProblem(f)).toBe('Give the reason or the resolution notes.');
    expect(resolveProblem({ ...f, resolutionNotes: 'Checked' })).toBeUndefined();
    expect(
      resolveBody(
        { concurrencyStamp: 'st' },
        { reason: ' Rate set ', resolutionNotes: '', evidenceReference: 'T-1' },
      ),
    ).toEqual({
      concurrencyStamp: 'st',
      reason: 'Rate set',
      resolutionNotes: null,
      evidenceReference: 'T-1',
    });
    expect(resolvePath('e 1')).toBe('/api/v1/operations/exceptions/e%201/resolve');
  });
  it("uses the server's required permission and labels the resolution mode (DEC30-CHK)", () => {
    const e = {
      status: 'Open',
      concurrencyStamp: 's',
      sourceDomain: 'Billing',
      canResolveIndependently: true,
      resolutionMode: 'Independent',
    };
    expect(resolvePermission(e)).toBe('operations.billing.exception_manage');
    const server = { ...e, requiredResolutionPermission: 'operations.billing.exception_other' };
    expect(resolvePermission(server)).toBe('operations.billing.exception_other');
    expect(canResolveHere(server, (p) => p === 'operations.billing.exception_manage')).toBe(false);
    expect(canResolveHere(server, (p) => p === 'operations.billing.exception_other')).toBe(true);
    expect(resolutionModeLabel('SourceWorkflowRequired')).toBe('Must be resolved on the source screen');
    expect(resolutionModeLabel(undefined)).toBe('Not stated by the server');
  });
  it('tells a source-workflow 409 from a stale or resolved one', () => {
    const p = (status: number, detail: string) => new ProblemDetailsError({ status, detail });
    expect(
      isSourceWorkflowConflict(
        p(409, "Exceptions in domain 'Portal' cannot be resolved directly from the general register."),
      ),
    ).toBe(true);
    expect(isSourceWorkflowConflict(p(409, 'BillingException is already Resolved.'))).toBe(false);
    expect(isSourceWorkflowConflict(p(400, 'Use the authoritative source workflow'))).toBe(false);
  });
});
