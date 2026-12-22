import { describe, expect, it } from 'vitest';
import { RELEASE_SENTENCE, emptyProposal, type Proposal } from './proposal-format';
import {
  camelize,
  clauseFrom,
  createBody,
  fromQuotation,
  fromTemplate,
  isStructured,
  templateBody,
  termsText,
  updateBody,
} from './proposal-structured';
import { templateLines } from './proposal-apply';
import { quotationDoc, renderDoc, salesOrderDoc } from './branded-print';
import type { Quotation } from './commercial-api';
import type { SalesOrder } from './so-api';

const sample = (): Proposal => ({
  ...emptyProposal(),
  startNote: 'Tentative',
  startDate: '2027-01-05',
  cargo: 'Canned food',
  volume: '250',
  volumeUnit: 'CBM',
  condition: 'Dry',
  durationMonths: '6',
  storageType: 'Dry – racked',
  location: 'Bay B2',
  handling: 'Warehouse',
  palletSpec: '100 × 120 cm',
  warehouseId: 'wh-1',
  warehouseName: 'Main warehouse',
  inclusions: [
    { text: 'Inbound and outbound handling', on: true },
    { text: 'Stock report', on: false },
  ],
  exclusions: [{ text: 'Customs clearance and duties', on: true }],
  minBilling: '1500',
  minBillingPer: 'month',
  invoiceCycle: 'Month end',
  releaseCondition: true,
  docs: [
    { partyDocumentRequirementId: 'pdr-1', documentTypeId: 'dt-1', name: 'Trade licence', isRequired: true },
  ],
  clauses: [
    { kind: 'validity', text: '', title: 'Validity' },
    { kind: 'notice', text: '30' },
    { kind: 'text', title: 'Insurance', text: 'x'.repeat(3000), commercialTermsId: 'ct-1' },
  ],
  notes: 'Rates agreed on the site visit.',
  bankId: 'bank-1',
});

describe('structured proposal (COMMERCIAL-006)', () => {
  it('builds the create body: details, ordered clauses without a length cap, documents, bank', () => {
    const b = createBody(sample(), '2027-01-01');
    expect(b.proposalDetails).toMatchObject({
      expectedServiceStartDate: '2027-01-05',
      serviceStartNote: 'Tentative',
      estimatedVolume: 250,
      estimatedVolumeUnit: 'CBM',
      expectedDuration: '6 months',
      offeredWarehouseId: 'wh-1',
      facilityNotes: 'Bay B2',
      scopeInclusions: ['Inbound and outbound handling'],
      scopeExclusions: ['Customs clearance and duties'],
      minimumBillingAmount: 1500,
      minimumBillingPeriod: 'month',
      goodsReleaseCondition: RELEASE_SENTENCE,
      additionalNotes: 'Rates agreed on the site visit.',
    });
    expect(b.commercialTermClauses).toEqual([
      {
        commercialTermsId: null,
        title: 'Validity',
        formattedText: 'This quotation is valid until 1 Jan 2027.',
        displayOrder: 1,
      },
      {
        commercialTermsId: null,
        title: '',
        formattedText: "Either party can terminate this contract by giving 30 days' written notice.",
        displayOrder: 2,
      },
      { commercialTermsId: 'ct-1', title: 'Insurance', formattedText: 'x'.repeat(3000), displayOrder: 3 },
    ]);
    expect(b.requiredDocuments).toEqual([
      {
        partyDocumentRequirementId: 'pdr-1',
        documentTypeId: 'dt-1',
        documentName: 'Trade licence',
        isRequired: true,
        notes: null,
        displayOrder: 1,
      },
    ]);
    expect(b).toMatchObject({ remittanceBankAccountId: 'bank-1', warehouseId: 'wh-1', remarks: null });
    expect(termsText(sample(), '2027-01-01').split('\n')[0]).toBe(
      '1. Validity: This quotation is valid until 1 Jan 2027.',
    );
  });

  it('reads the saved quotation back into the same sections', () => {
    const b = createBody(sample(), '2027-01-01');
    const back = fromQuotation({
      ...b,
      remarks: null,
      proposalDetails: { ...b.proposalDetails, offeredWarehouseName: 'Main warehouse' },
      requiredDocuments: b.requiredDocuments,
      commercialTermClauses: b.commercialTermClauses,
    });
    const want = sample();
    expect(back).toMatchObject({
      ...want,
      inclusions: [{ text: 'Inbound and outbound handling', on: true }],
      clauses: [
        { kind: 'validity', text: '', title: 'Validity' },
        { kind: 'notice', text: '30', title: '' },
        { kind: 'text', title: 'Insurance', text: 'x'.repeat(3000), commercialTermsId: 'ct-1' },
      ],
    });
  });

  it('falls back to the legacy text for quotations saved before the structured proposal', () => {
    const q = {
      proposalDetails: null,
      remarks: 'REQUIREMENTS\n- Cargo type: Steel\n\nNOTES\nOld note',
      commercialTerms: '1. All space is subject to availability.',
    };
    expect(isStructured(q)).toBe(false);
    const p = fromQuotation(q);
    expect(p.cargo).toBe('Steel');
    expect(p.notes).toBe('Old note');
    expect(p.clauses).toEqual([{ kind: 'text', text: 'All space is subject to availability.' }]);
  });

  it('clears explicitly on update what is now empty, and replaces legacy remarks', () => {
    const empty = { ...emptyProposal() };
    const u = updateBody(empty, '2027-01-01', {
      remarks: 'REQUIREMENTS\n- Cargo type: Steel',
      warehouseId: 'wh-1',
      remittanceBankAccountId: 'bank-1',
    });
    expect(u).toMatchObject({
      proposalDetails: null,
      clearProposalDetails: true,
      clearCommercialTermClauses: true,
      clearRequiredDocuments: true,
      clearWarehouseId: true,
      clearRemittanceBankAccount: true,
      remarks: '',
    });
    expect(updateBody(sample(), '2027-01-01', {})).toMatchObject({
      clearProposalDetails: false,
      clearRemittanceBankAccount: false,
      remarks: null,
    });
  });

  it('treats the server default clause heading as no heading', () => {
    expect(clauseFrom({ title: 'Clause 2', formattedText: 'Text' })).toEqual({
      kind: 'text',
      text: 'Text',
      title: '',
      commercialTermsId: null,
    });
  });
});

describe('server quotation templates (BE-142)', () => {
  const dto = {
    template: {
      id: 'tpl-1',
      code: 'AMB',
      name: 'Ambient storage',
      defaultValidityDays: 15,
      warehouseId: 'wh-1',
      remittanceBankAccountId: 'bank-1',
      // Stored by the server with .NET property names.
      proposalDefaultsJson: JSON.stringify({
        StorageCondition: 'Ambient',
        ScopeInclusions: ['Stock report'],
      }),
      commercialTermClausesJson: JSON.stringify([{ Title: 'Validity', FormattedText: 'x', DisplayOrder: 1 }]),
      requiredDocumentsJson: JSON.stringify([
        { PartyDocumentRequirementId: 'pdr-1', DocumentName: 'Licence' },
      ]),
      isActive: true,
      concurrencyStamp: 's',
    },
    lines: [
      { lineOrder: 2, serviceId: 'svc-gone', defaultQuantity: 1, uomCode: 'PLT', remarks: 'Wrapping' },
      { lineOrder: 1, serviceId: 'svc-1', defaultQuantity: 3, uomCode: 'PLT', chargeKind: 'OnRequest' },
      { lineOrder: 3, servicePackageId: 'pkg-1', defaultQuantity: 2, uomCode: 'UNIT' },
    ],
  };

  it('reads PascalCase template JSON', () => {
    expect(camelize({ A: [{ BcD: 1 }] })).toEqual({ a: [{ bcD: 1 }] });
    const t = fromTemplate(dto);
    expect(t.validityDays).toBe(15);
    expect(t.proposal).toMatchObject({
      condition: 'Ambient',
      warehouseId: 'wh-1',
      bankId: 'bank-1',
      inclusions: [{ text: 'Stock report', on: true }],
      clauses: [{ kind: 'validity' }],
      docs: [{ partyDocumentRequirementId: 'pdr-1', name: 'Licence' }],
    });
  });

  it('turns template lines into priced lines, packages and charge metadata; reports the rest', () => {
    const m = templateLines(
      dto,
      [{ id: 'svc-1', name: 'Storage', status: 'Active', uomCode: 'PLT' }],
      'tpl-1',
    );
    expect(m.lines).toHaveLength(1);
    expect(m.lines[0]).toMatchObject({ serviceId: 'svc-1', quantity: '3', mode: 'later', origin: 'tpl-1' });
    expect(m.meta[m.lines[0]!.key]).toMatchObject({ chargeKind: 'OnRequest' });
    expect(m.packages).toEqual([{ servicePackageId: 'pkg-1', quantity: 2 }]);
    expect(m.missing).toEqual(['Wrapping']);
  });

  it('saves the proposal as template defaults', () => {
    const b = templateBody(sample());
    expect(b.commercialTermClauses[0]).toMatchObject({
      title: 'Validity',
      formattedText: 'This quotation is valid for the period shown.',
    });
    expect(b).toMatchObject({ warehouseId: 'wh-1', remittanceBankAccountId: 'bank-1' });
  });
});

describe('printouts with the structured proposal', () => {
  const company = { name: 'Sample Logistics', lines: [] };
  const made = createBody(sample(), '2027-01-01');
  const printBody = {
    ...made,
    proposalDetails: { ...made.proposalDetails, offeredWarehouseName: 'Main warehouse' },
  };
  const quote = {
    id: 'qt-1',
    quotationNumber: 'QT-1',
    quotationDate: '2026-12-20',
    customerName: 'Sample Foods',
    currency: 'AED',
    validFrom: '2026-12-20',
    validUntil: '2027-01-01',
    paymentTermsDays: 30,
    currentRevisionNumber: 1,
    subtotalAmount: 10,
    lines: [
      {
        description: 'Storage',
        unitOfMeasure: 'PLT',
        quantity: 1,
        unitSellingPrice: 10,
        lineAmount: 10,
        isUnpriced: false,
        chargeKind: 'Recurring',
        rateDisplayText: 'AED 10 / PLT / day',
      },
    ],
    ...printBody,
    remittanceBankAccount: {
      bankAccountId: 'bank-1',
      accountCode: 'B1',
      accountName: 'Operating account',
      maskedAccountNumber: '****1234',
      currencyCode: 'AED',
      accountType: 'Bank',
      bankName: 'Sample Bank',
    },
    acceptedByName: 'A. Signer',
    acceptedByDesignation: 'Buyer',
    acceptedDate: '2026-12-21',
  } as unknown as Quotation;

  it('prints every structured section, the masked bank and the signatory', () => {
    const html = renderDoc(quotationDoc(quote, company));
    for (const t of [
      'Understanding of Requirements',
      'Main warehouse',
      'Scope of Services',
      'Payment &amp; Banking',
      '****1234',
      'Required Documents from the client',
      'Trade licence',
      'Validity: This quotation is valid until 1 Jan 2027.',
      'Insurance: xxx',
      'Recurring · AED 10 / PLT / day',
      'A. Signer',
      '21-Dec-2026',
    ])
      expect(html).toContain(t);
  });

  it('prints the source quotation’s proposal on its sales order', () => {
    const so = {
      id: 'so-1',
      orderNumber: 'SO-1',
      orderDate: '2026-12-22',
      currency: 'AED',
      customerName: 'Sample Foods',
      quotationId: 'qt-1',
      quotationNumber: 'QT-1',
      currentVersionNumber: 1,
      subtotalAmount: 10,
      lines: [],
    } as unknown as SalesOrder;
    const html = renderDoc(salesOrderDoc(so, company, quote));
    expect(html).toContain('Scope of Services');
    expect(html).toContain('Required Documents from the client');
    expect(html).toContain('Insurance: xxx');
    expect(renderDoc(salesOrderDoc(so, company))).not.toContain('Scope of Services');
  });
});
