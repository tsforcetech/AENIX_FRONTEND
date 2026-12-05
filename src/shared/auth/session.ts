import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PROTOTYPE_MODE } from '@/prototype/config';
import { protoDb, useProtoDb } from '@/prototype/store';
import { clearCsrf } from '@/shared/api/http';
import { isProblemDetailsError } from '@/shared/api/problem-details';
import { identityApi, type MeResponse, type UserScope } from './identity-api';

/**
 * Session (FE-INT-01 Wave 1). Real mode: the server-managed cookie session is read through
 * GET /api/v1/identity/auth/me; the SPA never sees or stores a token. Permissions and scopes
 * drive UX visibility only — the backend authorises every call.
 * Prototype mode (pnpm dev / build:prototype) keeps the demo personas and never calls the API.
 */
export type SessionStatus = 'unavailable' | 'checking' | 'anonymous' | 'authenticated' | 'error';
export type ActorType = 'staff' | 'customer' | 'vendor';

export interface SessionPrincipal {
  /** Opaque, server-issued identifiers. Party binding is server-side only. */
  userId: string;
  displayName: string;
  email: string;
  role: string;
  actorType: ActorType;
  /** Prototype only: which customer/vendor a portal persona represents. */
  partyId?: string;
  /** `module.resource.action` codes, for UX visibility only — never authorization. */
  permissions: readonly string[];
  /** Server-returned resource scopes (Company, Branch, Warehouse, Customer, Job, OwnRecord). */
  scopes?: readonly UserScope[];
  roles?: readonly string[];
  prototype: boolean;
}

export interface SessionState {
  status: SessionStatus;
  principal?: SessionPrincipal;
  /** Set when the account category has no UI here (e.g. System) — access is denied. */
  reason?: string;
}

export const SESSION_QUERY_KEY = ['session', 'me'] as const;

/** userCategory → UI area. Unknown or System accounts get no UI (deny by default). */
export function actorTypeFor(userCategory: string): ActorType | undefined {
  switch (userCategory.toLowerCase()) {
    case 'internal':
      return 'staff';
    case 'customerportal':
      return 'customer';
    case 'vendorportal':
      return 'vendor';
    default:
      return undefined;
  }
}

export function principalFromMe(me: MeResponse): SessionPrincipal | undefined {
  const actorType = actorTypeFor(me.userCategory);
  if (!actorType || !me.isActive) return undefined;
  const displayName = `${me.firstName} ${me.lastName}`.trim() || me.userName;
  return {
    userId: me.id,
    displayName,
    email: me.email,
    role:
      me.roles[0] ??
      (actorType === 'staff' ? 'Staff' : actorType === 'customer' ? 'Customer portal' : 'Vendor portal'),
    roles: me.roles,
    actorType,
    permissions: me.permissions,
    scopes: me.scopes,
    prototype: false,
  };
}

function useRealSession(): SessionState {
  const q = useQuery({
    queryKey: SESSION_QUERY_KEY,
    enabled: !PROTOTYPE_MODE,
    // No abort signal: a cancelled first check (StrictMode remount) must not leave the session pending.
    queryFn: async () => {
      try {
        return await identityApi.me();
      } catch (e) {
        // 401 (no / expired session) and 403 (pre-MFA session) both mean: sign in.
        if (isProblemDetailsError(e) && (e.status === 401 || e.status === 403)) return null;
        throw e;
      }
    },
    staleTime: 60_000,
    retry: false,
  });
  if (q.isPending) return { status: 'checking' };
  if (q.isError) return { status: 'error' };
  if (!q.data) return { status: 'anonymous' };
  const principal = principalFromMe(q.data);
  return principal
    ? { status: 'authenticated', principal }
    : { status: 'unavailable', reason: 'This account has no access to the AENIX web application.' };
}

export function useSession(): SessionState {
  const protoPrincipal = useProtoDb((db) => db.session);
  const real = useRealSession();
  if (!PROTOTYPE_MODE) return real;
  return protoPrincipal ? { status: 'authenticated', principal: protoPrincipal } : { status: 'anonymous' };
}

/** Real sign-out: end the server session, then drop every cached query (account isolation). */
export function useSignOut(): () => Promise<void> {
  const qc = useQueryClient();
  return async () => {
    if (PROTOTYPE_MODE) {
      signOut();
      return;
    }
    try {
      await identityApi.logout();
    } catch {
      /* session may already be gone; local state is cleared regardless */
    }
    clearCsrf();
    qc.clear();
    qc.setQueryData(SESSION_QUERY_KEY, null);
  };
}

const PROTOTYPE_PERSONAS: Record<ActorType, Omit<SessionPrincipal, 'email'>> = {
  staff: {
    userId: 'proto-staff',
    displayName: 'Aisha Khan',
    role: 'Operations manager',
    actorType: 'staff',
    permissions: ['*'],
    prototype: true,
  },
  customer: {
    userId: 'proto-customer',
    displayName: 'Priya Menon',
    role: 'Customer portal · Coral Bay Trading LLC',
    actorType: 'customer',
    partyId: 'cus-2',
    permissions: ['portal.customer.*'],
    prototype: true,
  },
  vendor: {
    userId: 'proto-vendor',
    displayName: 'Imran Shaikh',
    role: 'Vendor portal · Swift Haul Transport LLC',
    actorType: 'vendor',
    partyId: 'ven-1',
    permissions: ['portal.vendor.*'],
    prototype: true,
  },
};

/** PROTOTYPE sign-in: accepts any credentials and selects a persona. Never a real login. */
export function prototypeSignIn(email: string, actorType: ActorType): SessionPrincipal {
  if (!PROTOTYPE_MODE) throw new Error('Sign-in is unavailable: identity contract pending (ADR-004).');
  const principal: SessionPrincipal = { ...PROTOTYPE_PERSONAS[actorType], email };
  protoDb.update((db) => ({ ...db, session: principal }));
  return principal;
}

export function signOut(): void {
  protoDb.update((db) => ({ ...db, session: null }));
}
