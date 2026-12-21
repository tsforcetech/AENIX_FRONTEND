/**
 * INVOICE-001 (BE-155/156/157/158/164): the extra header fields of a sales invoice — service period,
 * customer contact, issuing branch, remittance bank and customer project — and how a draft edit sends them.
 * Contract: CreateDirectOrMilestoneSalesInvoiceRequest, PrepareSalesInvoiceFromBillingRequest,
 * UpdateSalesInvoiceDraftRequest, FinancialDocument (openapi-v1.json, backend 5d7d4cf).
 * Draft edit (SalesInvoiceService.cs UpdateDraftAsync): a field that is left out keeps its value, so a value
 * the user removed is sent as the matching `clear…` flag; the project has no clear flag and can only change.
 */

export interface InvoiceExtras {
  servicePeriodFrom: string;
  servicePeriodTo: string;
  customerContactId: string;
  branchId: string;
  remittanceBankAccountId: string;
  customerProjectId: string;
}

export const NO_EXTRAS: InvoiceExtras = {
  servicePeriodFrom: '',
  servicePeriodTo: '',
  customerContactId: '',
  branchId: '',
  remittanceBankAccountId: '',
  customerProjectId: '',
};

const s = (v: unknown) => (typeof v === 'string' ? v : '');

/** The saved values of a draft (FinancialDocument). */
export function extrasOf(doc: Record<string, unknown> | undefined): InvoiceExtras {
  if (!doc) return { ...NO_EXTRAS };
  return {
    servicePeriodFrom: s(doc.servicePeriodFrom).slice(0, 10),
    servicePeriodTo: s(doc.servicePeriodTo).slice(0, 10),
    customerContactId: s(doc.customerContactId),
    branchId: s(doc.branchId),
    remittanceBankAccountId: s(doc.remittanceBankAccountId),
    customerProjectId: s(doc.customerProjectId),
  };
}

const nul = (v: string) => (v.trim() ? v.trim() : null);

/** Problem with the service period, if any (both dates or neither; the end not before the start). */
export function servicePeriodProblem(from: string, to: string): string | false {
  if (!from && !to) return false;
  if (!from || !to) return 'Give both service period dates, or leave both blank.';
  if (to < from) return 'The service period ends before it starts.';
  return false;
}

/** New invoice (direct or from billing): blanks are sent as null (the server derives or defaults them). */
export function createExtras(x: InvoiceExtras, withProject = true): Record<string, unknown> {
  return {
    servicePeriodFrom: nul(x.servicePeriodFrom),
    servicePeriodTo: nul(x.servicePeriodTo),
    customerContactId: nul(x.customerContactId),
    branchId: nul(x.branchId),
    remittanceBankAccountId: nul(x.remittanceBankAccountId),
    ...(withProject ? { customerProjectId: nul(x.customerProjectId) } : {}),
  };
}

/**
 * Draft update: set what has a value; clear what the user emptied (it had a value before).
 * Unchanged empty fields send nothing to clear, so the server keeps any value it derived itself.
 */
export function updateExtras(before: InvoiceExtras, now: InvoiceExtras): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const periodNow = !!(now.servicePeriodFrom && now.servicePeriodTo);
  const periodBefore = !!(before.servicePeriodFrom || before.servicePeriodTo);
  if (periodNow) {
    out.servicePeriodFrom = now.servicePeriodFrom;
    out.servicePeriodTo = now.servicePeriodTo;
  } else if (periodBefore) {
    out.servicePeriodFrom = null;
    out.servicePeriodTo = null;
    out.clearServicePeriod = true;
  }
  const pair = (key: 'customerContactId' | 'branchId' | 'remittanceBankAccountId', flag: string) => {
    if (now[key]) out[key] = now[key];
    else if (before[key]) {
      out[key] = null;
      out[flag] = true;
    }
  };
  pair('customerContactId', 'clearCustomerContact');
  pair('branchId', 'clearBranch');
  pair('remittanceBankAccountId', 'clearRemittanceBankAccount');
  // No clear flag for the project (UpdateSalesInvoiceDraftRequest): it can be changed, not removed.
  out.customerProjectId = nul(now.customerProjectId);
  return out;
}

/** CompanyBankAccount as the selector list returns it (account numbers are never in this list). */
export interface CompanyBankAccount {
  id: string;
  accountCode: string;
  accountName: string;
  maskedAccountNumber?: string | null;
  currencyCode: string;
  accountType: string;
  branchId?: string | null;
  isDefaultRemittance?: boolean;
  isRemittanceApproved?: boolean;
  isActive: boolean;
  concurrencyStamp?: string;
}

/**
 * Accounts the server accepts as an invoice's remittance bank (ResolveRemittanceBankSnapshotAsync): active,
 * type Bank, approved for remittance, in the invoice currency, and either for every branch or for the
 * invoice's issuing branch. The label shows the masked number only.
 */
export function remittanceOptions(
  accounts: CompanyBankAccount[] | undefined,
  currency: string,
  branchId: string,
): { value: string; label: string }[] {
  const cur = currency.trim().toUpperCase();
  return (accounts ?? [])
    .filter(
      (a) =>
        a.isActive &&
        a.accountType?.toLowerCase() === 'bank' &&
        a.isRemittanceApproved === true &&
        (!cur || a.currencyCode?.toUpperCase() === cur) &&
        (!a.branchId || a.branchId === branchId),
    )
    .map((a) => ({
      value: a.id,
      label: [
        a.accountName || a.accountCode,
        a.maskedAccountNumber,
        a.currencyCode,
        a.isDefaultRemittance ? 'default' : '',
      ]
        .filter(Boolean)
        .join(' · '),
    }));
}

/** Last four characters of an account number or IBAN, masked (never show the full number on screen). */
export function maskTail(v: unknown): string {
  const t = typeof v === 'string' ? v.replace(/\s+/g, '') : '';
  if (!t) return '';
  return t.length <= 4 ? '****' : `****${t.slice(-4)}`;
}

/** Snapshot JSON written by the server when the invoice is saved (PascalCase keys); {} when absent or bad. */
export function snapshot(json: unknown): Record<string, unknown> {
  if (typeof json !== 'string' || !json.trim()) return {};
  try {
    const v = JSON.parse(json) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const pick = (o: Record<string, unknown>, ...keys: string[]) => {
  for (const k of keys) {
    const v = o[k] ?? o[k.charAt(0).toLowerCase() + k.slice(1)];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
};

/** Plain readback of the saved contact, branch and bank (no raw ids; bank numbers masked). */
export function extrasReadback(doc: Record<string, unknown>): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  const from = s(doc.servicePeriodFrom).slice(0, 10);
  const to = s(doc.servicePeriodTo).slice(0, 10);
  if (from || to) out.push({ label: 'Service period', value: `${from || '—'} to ${to || '—'}` });
  const project = s(doc.customerProjectSnapshot);
  if (project) out.push({ label: 'Project', value: project });
  const c = snapshot(doc.customerContactSnapshotJson);
  const contact = [pick(c, 'FullName'), pick(c, 'JobTitle')].filter(Boolean).join(', ');
  if (contact) out.push({ label: 'Attention', value: contact });
  const b = snapshot(doc.branchSnapshotJson);
  const branch = [pick(b, 'Name'), pick(b, 'City')].filter(Boolean).join(', ');
  if (branch) out.push({ label: 'Issuing branch', value: branch });
  const trn = pick(b, 'Trn') || s(doc.companyTrn);
  if (trn && (branch || doc.companyTrn)) out.push({ label: 'Our TRN', value: trn });
  const r = snapshot(doc.remittanceBankAccountSnapshotJson);
  const bank = [
    pick(r, 'BankName', 'BankNameOverride') || pick(r, 'AccountName'),
    maskTail(pick(r, 'Iban') || pick(r, 'AccountNumber')),
    pick(r, 'CurrencyCode'),
  ]
    .filter(Boolean)
    .join(' · ');
  if (bank) out.push({ label: 'Pay to', value: bank });
  return out;
}
