import { describe, expect, it } from 'vitest';
import type { Quotation } from './commercial-api';
import type { SalesOrder } from './so-api';
import { companyBlock, docDate, quotationDoc, renderDoc, salesOrderDoc } from './branded-print';

const company = companyBlock({
  legalName: 'Sample Logistics LLC',
  addressLine1: 'Office 1, Media City',
  city: 'Sharjah',
  phone: '+971 00 000 0000',
  logoUrl: 'javascript:alert(1)',
});

const quote = (o: Partial<Quotation> = {}): Quotation =>
  ({
    id: 'q1',
    quotationNumber: 'QT-0001',
    quotationDate: '2026-12-14',
    customerId: 'c1',
    customerCode: 'C1',
    customerName: 'Sample <Foods>',
    enquiryId: null,
    enquiryNumber: null,
    contactPerson: 'Buyer',
    contactEmail: 'buyer@example.com',
    contactPhone: null,
    currency: 'AED',
    validFrom: '2026-12-14',
    validUntil: '2026-12-30',
    paymentTermsDays: 30,
    commercialTerms:
      '1. Validity: This quotation is valid until 30 Dec 2026.\n2. All space is subject to availability.',
    remarks:
      'REQUIREMENTS\n- Start date: 4 Jan 2027 (tentative)\n- Cargo type: Canned food\n- Volume: 4 Pallets\n\nSCOPE — INCLUDED\n- Stock report\n\nSCOPE — EXCLUDED\n- Customs clearance and duties\n\nCOMMERCIAL CONDITIONS\n- Minimum billing: AED 750 per month\n- Invoice cycle: Month end',
    currentRevisionNumber: 1,
    status: 'Draft',
    subtotalAmount: 100,
    concurrencyStamp: 's',
    contentFingerprint: null,
    lines: [
      {
        id: 'l1',
        description: 'Ambient storage',
        unitOfMeasure: 'Per Pallet',
        quantity: 4,
        unitSellingPrice: 1.9,
        lineAmount: 7.6,
        isUnpriced: false,
        remarks: 'Per pallet per day occupied',
      },
      {
        id: 'l2',
        description: 'Sorting',
        unitOfMeasure: 'Per shipment',
        quantity: 1,
        unitSellingPrice: 0,
        lineAmount: 0,
        isUnpriced: true,
        remarks: null,
      },
    ],
    ...o,
  }) as unknown as Quotation;

describe('branded print', () => {
  it('formats dates as on the company proposals', () => {
    expect(docDate('2026-12-14')).toBe('14-Dec-2026');
    expect(docDate(null)).toBe('');
  });

  it('a quotation with proposal sections prints as a storage proposal with numbered sections', () => {
    const d = quotationDoc(quote(), company);
    expect(d.title).toBe('STORAGE PROPOSAL');
    expect(d.sections.map((s) => s.title)).toEqual([
      'Understanding of Requirements',
      'Scope of Services',
      'Commercial Proposal',
      'General Terms & Conditions',
      'Customer Acceptance',
    ]);
    const html = renderDoc(d);
    expect(html).toContain('<h2>3. Commercial Proposal</h2>');
    expect(html).toContain('Issue Date: 14-Dec-2026');
    expect(html).toContain('<b>Minimum billing:</b> AED 750 per month');
    expect(html).toContain('<b>Invoice Date:</b> End of each month');
    expect(html).toContain('<b>Payment Terms:</b> Within 30 days from the invoice date.');
    expect(html).toContain('>TBA<');
    expect(html).toContain('Rate (AED)');
    // Escaped customer text; an unsafe logo address is dropped (company name shown instead).
    expect(html).toContain('Sample &lt;Foods&gt;');
    expect(html).not.toContain('<Foods>');
    expect(html).not.toContain('javascript:');
    // The Aenix logo shipped with the app is used instead.
    expect(html).toMatch(
      /<img src="data:image\/png;base64,[A-Za-z0-9+/=]{100,}" alt="Sample Logistics LLC">/,
    );
  });

  it('a plain quotation prints quantities, amounts and the total', () => {
    const d = quotationDoc(quote({ remarks: null, commercialTerms: null }), company);
    expect(d.title).toBe('QUOTATION');
    const html = renderDoc(d);
    expect(html).toContain('Amount (AED)');
    expect(html).toContain('Total (AED, excluding 5% VAT)');
    expect(html).toContain('exclusive of 5% VAT');
    expect(html).toContain('"Page " counter(page) " of " counter(pages)');
    expect(html).toContain('Validity: This quotation is valid until 30-Dec-2026.');
  });

  it('a sales order prints its reference, services and acceptance', () => {
    const so = {
      id: 's1',
      orderNumber: 'SO-0001',
      orderDate: '2026-12-18',
      customerName: 'Sample Foods',
      customerCode: 'C1',
      customerPoRef: 'PO-77',
      quotationNumber: 'QT-0001',
      currency: 'AED',
      expectedServiceDate: '2026-12-20',
      originLocation: 'Jebel Ali',
      destinationLocation: 'Mussafah',
      subtotalAmount: 750,
      currentVersionNumber: 1,
      notes: 'Deliver before noon.',
      lines: [
        {
          id: 'x',
          description: 'FTL 40ft',
          unitOfMeasure: 'TRIP',
          orderedQuantity: 1,
          unitSellingPrice: 750,
          commercialAmount: 750,
          isUnpriced: false,
          remarks: null,
        },
      ],
    } as unknown as SalesOrder;
    const html = renderDoc(salesOrderDoc(so, company));
    expect(html).toContain('<h1>SALES ORDER</h1>');
    expect(html).toContain('PO-77');
    expect(html).toContain('Jebel Ali → Mussafah');
    expect(html).toContain('750.00');
    expect(html).toContain('2. Services ordered');
    expect(html).toContain('Customer Acceptance');
  });
});
