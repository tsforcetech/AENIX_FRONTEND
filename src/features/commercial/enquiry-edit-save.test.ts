import { describe, expect, it } from 'vitest';
import { ProblemDetailsError } from '@/shared/api/problem-details';
import type { Enquiry } from './commercial-api';
import {
  buildEnquiryUpdate,
  enquiryDeletable,
  enquiryEditable,
  headerOf,
  requirementsBody,
  rowsOf,
  serverReason,
  unappliedChanges,
  type EditRow,
} from './enquiry-edit-save';

const enquiry = {
  id: 'enq-1',
  enquiryNumber: 'ENQ-0001',
  customerId: 'cust-1',
  isProspect: false,
  prospectName: null,
  companyName: null,
  sourceId: 'src-1',
  enquiryTypeId: null,
  pipelineId: null,
  nextAction: 'Call',
  nextFollowUpDate: '2027-01-05',
  contactPerson: 'Rana',
  contactEmail: null,
  contactPhone: null,
  subject: 'Pallet storage',
  description: null,
  status: 'Open',
  requiredByDate: null,
  assignedUserId: 'u-9',
  branchId: 'br-1',
  convertedQuotationId: null,
  concurrencyStamp: 'en-1',
  requirements: [
    {
      id: 'req-1',
      serviceId: 'svc-1',
      requirementDescription: 'Ambient racks',
      estimatedQuantity: 40,
      unitOfMeasure: 'PLT',
      expectedDate: null,
      transportMode: 'Road',
      originLocation: 'JAFZA',
      remarks: 'keep me',
    },
    {
      id: 'req-2',
      serviceId: 'svc-2',
      requirementDescription: null,
      estimatedQuantity: 5,
      unitOfMeasure: 'PLT',
      expectedDate: '2027-01-10T00:00:00',
    },
  ],
} as unknown as Enquiry;

describe('requirementsBody', () => {
  it('keeps saved ids, sends null for new rows and leaves removed rows out', () => {
    const rows = rowsOf(enquiry);
    expect(rows[1]!.expectedDate).toBe('2027-01-10');
    const edited: EditRow[] = [
      { ...rows[0]!, estimatedQuantity: '45' },
      // req-2 removed from the grid
      {
        id: '',
        serviceId: 'svc-3',
        requirementDescription: '',
        estimatedQuantity: '2',
        unitOfMeasure: 'TRIP',
        expectedDate: '',
      },
      // an untouched blank row is not sent
      {
        id: '',
        serviceId: '',
        requirementDescription: '',
        estimatedQuantity: '1',
        unitOfMeasure: '',
        expectedDate: '',
      },
    ];
    const body = requirementsBody(edited, enquiry.requirements);
    expect(body.map((r) => r.id)).toEqual(['req-1', null]);
    expect(body.some((r) => r.id === 'req-2')).toBe(false);
    expect(body[0]).toMatchObject({
      serviceId: 'svc-1',
      estimatedQuantity: 45,
      unitOfMeasure: 'PLT',
      // fields the grid does not show come back unchanged
      transportMode: 'Road',
      originLocation: 'JAFZA',
      remarks: 'keep me',
      destinationLocation: null,
    });
    expect(body[1]).toMatchObject({
      serviceId: 'svc-3',
      requirementDescription: null,
      estimatedQuantity: 2,
      transportMode: null,
      remarks: null,
      expectedDate: null,
    });
  });

  it('an emptied grid sends an empty list (removes every service)', () => {
    expect(requirementsBody([], enquiry.requirements)).toEqual([]);
  });
});

describe('buildEnquiryUpdate', () => {
  it('unchanged form: the saved header with the stamp and every saved row', () => {
    const body = buildEnquiryUpdate(enquiry, headerOf(enquiry), rowsOf(enquiry));
    expect(body).toMatchObject({
      subject: 'Pallet storage',
      contactPerson: 'Rana',
      assignedUserId: 'u-9',
      branchId: 'br-1',
      concurrencyStamp: 'en-1',
      customerId: 'cust-1',
      isProspect: false,
      prospectName: null,
      sourceId: 'src-1',
      pipelineId: null,
      nextAction: 'Call',
      nextFollowUpDate: '2027-01-05',
    });
    expect(body.requirements.map((r) => r.id)).toEqual(['req-1', 'req-2']);
  });

  it('switching to a prospect drops the customer and sends the prospect', () => {
    const h = {
      ...headerOf(enquiry),
      who: 'prospect' as const,
      prospectName: ' Gulf Foods ',
      nextAction: '',
    };
    const body = buildEnquiryUpdate(enquiry, h, []);
    expect(body).toMatchObject({
      customerId: null,
      isProspect: true,
      prospectName: 'Gulf Foods',
      nextAction: '',
      requirements: [],
    });
  });
});

describe('rules', () => {
  it('delete and edit follow the server rules', () => {
    expect(enquiryDeletable({ convertedQuotationId: null, status: 'Cancelled' })).toBe(true);
    expect(enquiryDeletable({ convertedQuotationId: 'qt-1', status: 'Open' })).toBe(false);
    expect(enquiryDeletable({ convertedQuotationId: null, status: 'Quoted' })).toBe(false);
    expect(enquiryEditable({ convertedQuotationId: null, status: 'In_Progress' })).toBe(true);
    expect(enquiryEditable({ convertedQuotationId: null, status: 'Closed' })).toBe(false);
  });

  it('shows the server reason for a refusal, the safe text otherwise', () => {
    const linked = new ProblemDetailsError({
      status: 409,
      title: 'Conflict',
      detail: 'Enquiry is linked to quotation QT-0001.',
    });
    expect(serverReason(linked)).toBe('Enquiry is linked to quotation QT-0001.');
    expect(serverReason(new ProblemDetailsError({ status: 500, detail: 'stack trace' }))).toBe(
      'Something went wrong. Please try again.',
    );
  });
});

describe('unappliedChanges', () => {
  const sent = {
    isProspect: false,
    customerId: 'c2',
    sourceId: 's1',
    enquiryTypeId: null,
    pipelineId: 'p1',
    nextFollowUpDate: '2027-01-05',
    requirements: [{ serviceId: 'a', estimatedQuantity: 2 }],
  } as unknown as Parameters<typeof unappliedChanges>[0];

  it('is empty when the reply matches what was sent', () => {
    expect(
      unappliedChanges(sent, {
        customerId: 'c2',
        sourceId: 's1',
        pipelineId: 'p1',
        nextFollowUpDate: '2027-01-05T00:00:00Z',
        requirements: [{ serviceId: 'a', estimatedQuantity: 2 }] as never,
      }),
    ).toEqual([]);
  });

  it('lists what an older API ignored', () => {
    expect(
      unappliedChanges(sent, {
        customerId: 'c1',
        sourceId: 's1',
        pipelineId: null,
        nextFollowUpDate: null,
        requirements: [{ serviceId: 'b', estimatedQuantity: 1 }] as never,
      }),
    ).toEqual(['customer', 'pipeline', 'follow-up date', 'services']);
  });
});
