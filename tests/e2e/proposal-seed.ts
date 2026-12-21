import type { MockState } from './mock-api';

/**
 * Fake quotation templates (BE-142) as the server stores them: proposal defaults, clauses and documents
 * as PascalCase JSON, lines by service id. Shared by the quote-fast, quick-quote and proposal specs.
 */
const line = (
  serviceId: string,
  uomCode: string,
  lineOrder: number,
  extra: Record<string, unknown> = {},
) => ({
  id: `tl-${lineOrder}`,
  lineOrder,
  serviceId,
  servicePackageId: null,
  defaultQuantity: 1,
  uomCode,
  chargeKind: 'Recurring',
  rateDisplayText: null,
  minimumCharge: null,
  chargingPeriod: null,
  remarks: null,
  ...extra,
});

const clause = (DisplayOrder: number, Title: string | null, FormattedText: string) => ({
  DisplayOrder,
  CommercialTermsId: null,
  Title,
  FormattedText,
});

export function seedTemplates(state: MockState, docRequirements: Record<string, unknown>[] = []) {
  state.proposal = {
    docRequirements,
    templates: [
      {
        template: {
          id: 'tpl-cs',
          code: 'CHL',
          name: 'Chiller storage',
          defaultValidityDays: 15,
          warehouseId: null,
          remittanceBankAccountId: null,
          proposalDefaultsJson: JSON.stringify({
            StorageCondition: 'Chiller +7 °C',
            StorageType: 'Chiller +7 °C',
            ServiceStartNote: 'Immediate',
            EstimatedVolumeUnit: 'TBD',
            ScopeInclusions: ['Receipt, put-away and rack/floor storage', 'Monthly stock report'],
            ScopeExclusions: ['Customs clearance and duties'],
            MinimumBillingAmount: 1500,
            MinimumBillingPeriod: 'month',
            InvoiceCycle: 'Month end',
          }),
          commercialTermClausesJson: JSON.stringify([
            clause(1, 'Validity', 'This quotation is valid for the period shown.'),
            clause(2, 'Clause 2', 'All space is subject to availability.'),
            clause(3, 'Insurance', 'Goods are stored at the owner’s risk.'),
            clause(4, null, "Either party can terminate this contract by giving 15 days' written notice."),
          ]),
          requiredDocumentsJson: null,
          isActive: true,
          concurrencyStamp: 't-1',
        },
        lines: [
          line('svc-cs', 'PLT', 1, {
            remarks: 'Per pallet per day occupied',
            rateDisplayText: 'per pallet / day',
          }),
          line('svc-in', 'PLT', 2, { chargeKind: 'OneTime' }),
          line('svc-out', 'PLT', 3, { chargeKind: 'OneTime' }),
          line('svc-dep', 'UNIT', 4, { chargeKind: 'RefundableDeposit' }),
          line('svc-wrap', 'PLT', 5, { chargeKind: 'IfRequired', remarks: 'Wrapping charges' }),
        ],
      },
      {
        template: {
          id: 'tpl-dry',
          code: 'DRY',
          name: 'Dry storage (CBM)',
          defaultValidityDays: 15,
          proposalDefaultsJson: JSON.stringify({ StorageCondition: 'Ambient', EstimatedVolumeUnit: 'CBM' }),
          commercialTermClausesJson: JSON.stringify([
            clause(1, 'Validity', 'This quotation is valid for the period shown.'),
          ]),
          requiredDocumentsJson: null,
          isActive: true,
          concurrencyStamp: 't-2',
        },
        lines: [
          line('svc-cs', 'CBM', 1),
          line('svc-in', 'PLT', 2, { chargeKind: 'OneTime' }),
          line('svc-out', 'PLT', 3, { chargeKind: 'OneTime' }),
          line('svc-dep', 'UNIT', 4, { chargeKind: 'RefundableDeposit' }),
        ],
      },
      {
        template: {
          id: 'tpl-old',
          code: 'OLD',
          name: 'Retired template',
          defaultValidityDays: 30,
          isActive: false,
          concurrencyStamp: 't-3',
        },
        lines: [],
      },
    ],
  };
}
