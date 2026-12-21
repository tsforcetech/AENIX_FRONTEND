import { describe, expect, it } from 'vitest';
import { exceptionOpen, linkedInvoiceHref } from './billing-api';
import { linkedInvoiceSummary } from './billing-delta';

const inv = (invoiceNumber: string, invoiceType = 'SalesInvoice') => ({
  invoiceDocumentId: invoiceNumber,
  invoiceNumber,
  invoiceType,
  invoiceStatus: 'Draft',
  allocatedAmount: 10,
  currencyCode: 'AED',
});

describe('billing delta (BE-010/052/053)', () => {
  it('opens sales and purchase invoices in Accounts, nothing else', () => {
    expect(linkedInvoiceHref(inv('A'))).toBe('sales-invoices');
    expect(linkedInvoiceHref(inv('B', 'PurchaseInvoice'))).toBe('purchase-invoices');
    expect(linkedInvoiceHref(inv('C', 'CustomerCreditNote'))).toBeUndefined();
    expect(linkedInvoiceHref(inv('D', 'External'))).toBeUndefined();
  });
  it('summarises linked invoices for a list cell', () => {
    expect(linkedInvoiceSummary([])).toBe('—');
    expect(linkedInvoiceSummary([inv('INV-1'), inv('INV-2'), inv('INV-3')])).toBe('INV-1, INV-2 (+1)');
  });
  it('offers assign / resolve only while an exception is open', () => {
    expect(exceptionOpen('Open')).toBe(true);
    expect(exceptionOpen('Resolved')).toBe(false);
  });
});
