import { canCallBranch } from '@/shared/auth/operation-permissions';
import type { SessionPrincipal } from '@/shared/auth/session';
import { PRICING } from './pricing-api';

export const LOOKUP = `${PRICING}/rate-lookup`;
export const OVERRIDES = `${PRICING}/overrides`;
/** rateType comparison is case-insensitive (contract conditionNotes). */
export const sameType = (a: unknown, b: unknown) =>
  typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Rate types this user may look up (handoff C1, contract x-permission conditionalRules of rate-lookup):
 * Buying needs pricing.buying_rate.view; Selling needs any of pricing.selling_rate.view, pricing.price_list.view,
 * commercial.quotation.manage, commercial.quotation.view. Buying-rate permission alone never opens Selling.
 */
export function rateLookupTypes(principal: SessionPrincipal | undefined): ('Selling' | 'Buying')[] {
  return (['Selling', 'Buying'] as const).filter((t) => canCallBranch(principal, 'POST', LOOKUP, t));
}
