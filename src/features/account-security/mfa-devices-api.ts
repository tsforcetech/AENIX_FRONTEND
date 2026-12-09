import { api } from '@/shared/api/http';

/**
 * Multi-device MFA management (BACKEND-MFA-MULTIDEVICE-001/002, AENIX 99ffc21) — authenticated,
 * MFA-satisfied session + CSRF. Shapes from MfaDevicesListResponse / MfaDeviceDto / MfaDeviceSetup*
 * / MfaDeviceVerify* / RenameMfaDeviceRequest / RevokeMfaDeviceRequest / RegenerateRecoveryCodes*.
 * Secrets (key, qrCodeUri, recovery codes) are never cached, stored or logged.
 */
const MFA = '/api/v1/identity/auth/mfa';

export interface MfaDevice {
  id: string;
  deviceName: string;
  status: string; // Active | Pending | Revoked | Cancelled | Expired
  createdAtUtc: string;
  verifiedAtUtc: string | null;
  lastUsedAtUtc: string | null;
  enrollmentExpiresAtUtc: string | null;
  revokedAtUtc: string | null;
  canRevoke: boolean;
}
export interface MfaDevicesList {
  activeCount: number;
  pendingCount: number;
  maxActiveDevices: number;
  maxPendingDevices: number;
  devices: MfaDevice[];
}
export interface MfaDeviceSetup {
  deviceId: string;
  deviceName: string;
  key: string;
  formattedKey: string;
  qrCodeUri: string;
  expiresAtUtc: string;
}
/** Step-up proof: a fresh code from an existing authenticator, or one unused recovery code. */
export type StepUp = { currentMfaCode: string | null; currentRecoveryCode: string | null };

export const MFA_DEVICES_KEY = ['identity', 'mfa-devices'] as const;

export const mfaDevicesApi = {
  list: (signal?: AbortSignal) => api.get<MfaDevicesList>(`${MFA}/devices`, { signal }),
  setup: (deviceName: string, proof: StepUp) =>
    api.post<MfaDeviceSetup>(`${MFA}/devices/setup`, { deviceName, ...proof }),
  verify: (id: string, code: string) =>
    api.post<{ success: boolean; deviceId: string; status: string; message: string }>(
      `${MFA}/devices/${encodeURIComponent(id)}/verify`,
      { code },
    ),
  cancel: (id: string) => api.post<{ success: boolean }>(`${MFA}/devices/${encodeURIComponent(id)}/cancel`),
  rename: (id: string, deviceName: string) =>
    api.put<MfaDevice>(`${MFA}/devices/${encodeURIComponent(id)}`, { deviceName }),
  revoke: (id: string, proof: StepUp, reason: string | null) =>
    api.post<{ success: boolean }>(`${MFA}/devices/${encodeURIComponent(id)}/revoke`, { ...proof, reason }),
  regenerateRecoveryCodes: (proof: StepUp) =>
    api.post<{ success: boolean; recoveryCodes: string[]; message: string }>(
      `${MFA}/recovery-codes/regenerate`,
      proof,
    ),
};
