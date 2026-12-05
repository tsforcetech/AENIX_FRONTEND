import { api, clearCsrf, refreshCsrf } from '@/shared/api/http';

/**
 * Identity endpoints (FE-INT-01 Wave 1). Source of truth, pinned backend 9a39dbf:
 * backend/src/Aenix.Modules/Identity/Endpoints/IdentityEndpoints.cs and
 * backend/src/Aenix.Modules/Identity/Application/IdentityDtos.cs.
 * JSON is camelCase (ASP.NET default). Session = HttpOnly `aenix_session` cookie, never read here.
 */

/** UserDto (IdentityDtos.cs L59). */
export interface UserDto {
  id: string;
  userName: string;
  email: string;
  firstName: string;
  lastName: string;
  /** 'Internal' | 'CustomerPortal' | 'VendorPortal' | 'System' (IdentityModels.cs L23). */
  userCategory: string;
  isActive: boolean;
  twoFactorEnabled: boolean;
  roles: string[];
}

/** LoginResponse (IdentityDtos.cs L6). `user` is null while MFA is pending. */
export interface LoginResponse {
  success: boolean;
  requiresMfa: boolean;
  user: UserDto | null;
  message: string | null;
  mfaState?: 'ChallengeRequired' | 'EnrollmentRequired' | null;
}

/** MfaSetupResponse (IdentityDtos.cs L10). Sensitive: shown once, never stored. */
export interface MfaSetupResponse {
  key: string;
  formattedKey: string;
  qrCodeUri: string;
}

/** MfaVerifyResponse (IdentityDtos.cs L14). Recovery codes are shown once. */
export interface MfaVerifyResponse {
  success: boolean;
  recoveryCodes: string[] | null;
  message: string | null;
}

/** AenixUserScope as serialised by GET /me (IdentityModels.cs L52). */
export interface UserScope {
  scopeType: string;
  scopeValue: string;
  isAllowed: boolean;
}

/** Anonymous object returned by GET /api/v1/identity/auth/me (IdentityEndpoints.cs L469–497). */
export interface MeResponse {
  id: string;
  userName: string;
  email: string;
  firstName: string;
  lastName: string;
  userCategory: string;
  isActive: boolean;
  twoFactorEnabled: boolean;
  roles: string[];
  permissions: string[];
  scopes: UserScope[];
}

const AUTH = '/api/v1/identity/auth';
const quiet = { suppressSessionExpiry: true } as const;

export const identityApi = {
  me: (signal?: AbortSignal) => api.get<MeResponse>(`${AUTH}/me`, { ...quiet, signal }),
  login: (userNameOrEmail: string, password: string) =>
    api.post<LoginResponse>(`${AUTH}/login`, { userNameOrEmail, password }, quiet),
  /** POST /mfa/challenge — MfaChallengeRequest: exactly one of code / recoveryCode. */
  challenge: (input: { code: string } | { recoveryCode: string }) =>
    api.post<{ success: boolean; user: UserDto; message: string }>(
      `${AUTH}/mfa/challenge`,
      'code' in input
        ? { code: input.code, recoveryCode: null }
        : { code: null, recoveryCode: input.recoveryCode },
      quiet,
    ),
  /** POST /mfa/setup — bodyless (handler takes no request DTO). */
  setup: () => api.post<MfaSetupResponse>(`${AUTH}/mfa/setup`, undefined, quiet),
  verify: (code: string) => api.post<MfaVerifyResponse>(`${AUTH}/mfa/verify`, { code }, quiet),
  logout: () => api.post<{ message: string }>(`${AUTH}/logout`, undefined, quiet),
};

/** After any identity change the antiforgery token is bound to a new identity: fetch a fresh one. */
export async function afterIdentityChange(): Promise<void> {
  clearCsrf();
  await refreshCsrf();
}
