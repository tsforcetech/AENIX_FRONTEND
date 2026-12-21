import {
  STANDARD_EXCLUSIONS,
  STANDARD_INCLUSIONS,
  withStandard,
  type Proposal,
} from './proposal-format';
import { fromTemplate } from './proposal-structured';
import type { ChargeMeta, QuotationTemplateDto } from './proposal-api';
import { blankLine, type PricedLine } from './PricedLines';

/** The scope checklists with the standard items offered (unticked unless saved). */
export const withStd = (p: Proposal): Proposal => ({
  ...p,
  inclusions: withStandard(p.inclusions, STANDARD_INCLUSIONS),
  exclusions: withStandard(p.exclusions, STANDARD_EXCLUSIONS),
});

export interface PackagePick {
  servicePackageId: string;
  quantity: number;
}

interface ServiceLike {
  id: string;
  code?: string;
  name: string;
  status?: string;
  uomCode?: string | null;
}

/**
 * A server template (BE-142) applied to the editor: its proposal, its service lines as priced lines
 * (the price is looked up as for any line), its package lines as inline packages (CreateQuotationRequest
 * `packages`, priced by the server on save), the lines' charge metadata (BE-136) and the validity days.
 * Lines whose service is not active for this user are listed in `missing`, never invented.
 */
export function templateLines(dto: QuotationTemplateDto, services: readonly ServiceLike[], origin: string) {
  const applied = fromTemplate(dto);
  const lines: PricedLine[] = [];
  const meta: Record<number, ChargeMeta> = {};
  const packages: PackagePick[] = [];
  const missing: string[] = [];
  for (const t of applied.lines) {
    const qty = Number(t.defaultQuantity);
    if (t.servicePackageId) {
      packages.push({ servicePackageId: t.servicePackageId, quantity: qty > 0 ? qty : 1 });
      continue;
    }
    const s = services.find((x) => x.id === t.serviceId && (!x.status || x.status === 'Active'));
    if (!s) {
      missing.push(t.remarks?.trim() || 'a service that is not active');
      continue;
    }
    const l: PricedLine = {
      ...blankLine(),
      serviceId: s.id,
      description: s.name,
      uom: t.uomCode || s.uomCode || '',
      quantity: String(qty > 0 ? qty : 1),
      remarks: t.remarks ?? '',
      mode: t.chargeKind === 'OnRequest' ? 'later' : 'rate',
      origin,
    };
    lines.push(l);
    meta[l.key] = {
      chargeKind: t.chargeKind ?? null,
      rateDisplayText: t.rateDisplayText ?? null,
      minimumCharge: t.minimumCharge == null || t.minimumCharge === '' ? null : Number(t.minimumCharge),
      chargingPeriod: t.chargingPeriod ?? null,
    };
  }
  return { ...applied, lines, meta, packages, missing };
}

/** What the template picker says when there is nothing to pick. */
export function templatesNote(allowed: boolean, canManage: boolean) {
  if (!allowed) return 'Templates need access to commercial settings.';
  return canManage
    ? 'No quotation templates yet — add them under Settings → Quotation templates.'
    : 'No quotation templates yet.';
}
