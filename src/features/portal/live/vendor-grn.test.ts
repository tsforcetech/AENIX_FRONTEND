import { describe, expect, it } from 'vitest';
import {
  grnFormProblems,
  grnUploadBody,
  grnUploadRefusal,
  vendorJobKey,
  warehouseRelationText,
  type GrnForm,
} from './portal-logic';

const form: GrnForm = {
  warehouseId: 'w1',
  jobId: '',
  referenceNumber: ' GRN-77 ',
  quantity: '',
  uomCode: '',
  notes: '',
};

describe('C5 vendor GRN upload', () => {
  it('keys general job rows by job and purchase order', () => {
    expect(vendorJobKey({ id: 'j', purchaseOrderId: 'p1' })).toBe('j:p1');
    expect(vendorJobKey({ id: 'j', purchaseOrderId: null })).toBe('j:-');
  });

  it('asks for a job only where the warehouse is authorised through a job', () => {
    expect(grnFormProblems(form, false)).toEqual({});
    expect(grnFormProblems(form, true)).toEqual({ jobId: 'Choose the job the goods belong to' });
    expect(grnFormProblems({ ...form, warehouseId: '', referenceNumber: ' ', quantity: '0' }, true)).toEqual({
      warehouseId: 'Choose the warehouse',
      referenceNumber: 'Enter your GRN reference',
      quantity: 'Enter a quantity above zero',
    });
  });

  it('sends the contract fields, jobId null when none, and the given idempotency key', () => {
    expect(grnUploadBody(form, null, 'k1')).toEqual({
      warehouseId: 'w1',
      jobId: null,
      referenceNumber: 'GRN-77',
      notes: null,
      attachmentDocumentId: null,
      idempotencyKey: 'k1',
      quantity: null,
      uomCode: null,
    });
    expect(
      grnUploadBody({ ...form, jobId: 'j1', quantity: '12.5', uomCode: 'CTN' }, 'd1', 'k1'),
    ).toMatchObject({
      jobId: 'j1',
      quantity: 12.5,
      uomCode: 'CTN',
      attachmentDocumentId: 'd1',
    });
  });

  it('keeps the server reason on refusals', () => {
    const d = "JobIdRequiredForWarehouseGrn: Warehouse 'w1' is authorized only via assigned jobs.";
    expect(grnUploadRefusal(403, d)).toEqual({
      title: 'This warehouse needs a job. Choose the job the goods belong to.',
      reason: d,
    });
    expect(grnUploadRefusal(400, "Active warehouse 'w1' not found.").reason).toBe(
      "Active warehouse 'w1' not found.",
    );
    expect(grnUploadRefusal(403, undefined)).toEqual({
      title: 'The server refused this goods received note.',
    });
  });

  it('explains the warehouse relation', () => {
    expect(warehouseRelationText({ sourceRelation: 'AssignedJob', requiresJobId: true })).toMatch(
      /choose the job/,
    );
    expect(warehouseRelationText({ sourceRelation: 'WarehouseOperator', requiresJobId: false })).toMatch(
      /optional/,
    );
  });
});
