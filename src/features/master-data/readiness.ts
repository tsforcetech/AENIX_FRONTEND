import { humanize } from '@/shared/contract/schema';

/**
 * BE-017: plain names for the set-up a service is missing. The server reports the missing field names
 * (MasterRepository.GetEnterpriseSetupReadinessAsync); unknown names fall back to a readable form
 * without a trailing "Id".
 */
const PREREQUISITE_LABELS: Record<string, string> = {
  ChargeTypeId: 'Charge type',
  VatTypeId: 'VAT type',
  VatRateId: 'VAT rate',
  DefaultBillingProfileId: 'Billing profile',
  DefaultExecutionMethodId: 'Execution method',
};

export function prerequisiteLabel(code: string): string {
  return PREREQUISITE_LABELS[code] ?? humanize(code.replace(/Id$/, ''));
}
