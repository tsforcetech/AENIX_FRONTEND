import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { addDays } from './commercial-api';
import type { Address, Contact, CustomerDetail } from './PricedLines';

/**
 * Smart defaults for entry screens (UX-008-B), only from data the API returns:
 * - the document currency starts as the company's currency (CompanyDto.currencyCode, GET
 *   /api/v1/master/company) when the user may read the company; CustomerDto carries no currency;
 * - payment terms come from CustomerDto.paymentTermsDays (else creditDays);
 * - the contact is the customer's primary contact; the address its default billing address;
 * - no company-level quotation validity exists in the contract, so "Valid until" starts empty with
 *   7 / 15 / 30-day chips;
 * - the last branch a user chose is remembered in this browser (id only, per user).
 */

/** The company's currency, or `fallback` while unknown or not readable. */
export function useCompanyCurrency(fallback = 'AED'): string {
  const principal = useSession().principal;
  const allowed =
    !!principal && principal.actorType === 'staff' && hasPermission(principal, 'master.company.view');
  const q = useQuery({
    queryKey: ['master', 'company'],
    enabled: allowed,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: ({ signal }) => api.get<Record<string, unknown>>('/api/v1/master/company', { signal }),
  });
  const code = allowed ? q.data?.currencyCode : undefined;
  return typeof code === 'string' && code ? code : fallback;
}

/** Payment terms (days) from the customer, as text for the field; undefined when the customer has none. */
export const customerTermsDays = (c: CustomerDetail): string | undefined => {
  const d = c.paymentTermsDays ?? c.creditDays;
  return d == null ? undefined : String(d);
};

export const primaryContact = (cs: Contact[]) => cs.find((x) => x.isPrimary) ?? cs[0];

/** Default billing address, else any billing address, else the default one, else the first. */
export const billingAddress = (as: Address[]) =>
  as.find((a) => a.isDefault && a.addressType === 'Billing') ??
  as.find((a) => a.addressType === 'Billing') ??
  as.find((a) => a.isDefault) ??
  as[0];

/** Validity chips: 7, 15 and 30 days from the given date. */
export const validityPresets = (from: string) =>
  from
    ? [7, 15, 30].map((n) => ({
        label: `${n} days`,
        ariaLabel: `Valid for ${n} days`,
        value: addDays(from, n),
      }))
    : [];

const branchKey = (userId: string) => `aenix.entry.last-branch.${userId}`;

/** The branch this user chose last on an entry form (a UI preference: the id only). */
export function readLastBranch(userId: string): string {
  try {
    return window.localStorage.getItem(branchKey(userId)) ?? '';
  } catch {
    return '';
  }
}

export function rememberBranch(userId: string, branchId: string) {
  try {
    if (branchId) window.localStorage.setItem(branchKey(userId), branchId);
    else window.localStorage.removeItem(branchKey(userId));
  } catch {
    /* storage unavailable */
  }
}
