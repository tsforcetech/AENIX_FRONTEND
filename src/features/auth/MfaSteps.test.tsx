import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MfaEnrollStep, isTotpUri } from './MfaSteps';

const setupMock = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock('@/shared/auth/identity-api', () => ({
  identityApi: { setup: () => setupMock.fn(), verify: vi.fn(), challenge: vi.fn() },
}));

const SYNTHETIC = 'otpauth://totp/AENIX%20ERP:synthetic?secret=JBSWY3DPEHPK3PXP&issuer=AENIX%20ERP&digits=6';

function mount(qc = new QueryClient()) {
  const r = render(
    <QueryClientProvider client={qc}>
      <MfaEnrollStep onDone={async () => {}} onCancel={() => {}} />
    </QueryClientProvider>,
  );
  return { ...r, qc };
}

describe('isTotpUri', () => {
  it('accepts only otpauth TOTP URIs', () => {
    expect(isTotpUri(SYNTHETIC)).toBe(true);
    expect(isTotpUri('otpauth://hotp/x?secret=A')).toBe(false);
    expect(isTotpUri('https://evil.example/qr?secret=A')).toBe(false);
    expect(isTotpUri('javascript:alert(1)')).toBe(false);
    expect(isTotpUri('')).toBe(false);
    expect(isTotpUri(undefined)).toBe(false);
  });
});

describe('MfaEnrollStep', () => {
  beforeEach(() => setupMock.fn.mockReset());

  it('renders a local QR code from the exact server URI plus the manual key fallback', async () => {
    setupMock.fn.mockResolvedValue({ key: 'K', formattedKey: 'jbsw y3dp', qrCodeUri: SYNTHETIC });
    mount();
    const qr = await screen.findByRole('img', { name: /QR code/ });
    expect(qr.tagName.toLowerCase()).toBe('svg');
    expect(qr.querySelector('image')).toBeNull(); // no remote image
    expect(screen.getByText('jbsw y3dp')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open in authenticator app/ })).toHaveAttribute(
      'href',
      SYNTHETIC,
    );
    expect(setupMock.fn).toHaveBeenCalledTimes(1);
  });

  it('does not render a QR code or link for a malformed URI, but keeps the setup key', async () => {
    setupMock.fn.mockResolvedValue({ key: 'K', formattedKey: 'jbsw y3dp', qrCodeUri: 'https://x.example/' });
    mount();
    expect(await screen.findByText('The QR code could not be shown')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /QR code/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Open in authenticator app/ })).toBeNull();
    expect(screen.getByText('jbsw y3dp')).toBeInTheDocument();
  });

  it('offers a retry when setup fails', async () => {
    setupMock.fn.mockRejectedValueOnce(new Error('boom'));
    mount();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('removes the setup secret from the mutation cache after unmount', async () => {
    setupMock.fn.mockResolvedValue({ key: 'SECRET', formattedKey: 'se cret', qrCodeUri: SYNTHETIC });
    const { qc, unmount } = mount();
    await screen.findByText('se cret');
    unmount();
    await new Promise((r) => setTimeout(r, 10));
    const leftovers = qc
      .getMutationCache()
      .getAll()
      .map((m) => JSON.stringify(m.state.data ?? null));
    expect(leftovers.join('')).not.toContain('SECRET');
  });
});
