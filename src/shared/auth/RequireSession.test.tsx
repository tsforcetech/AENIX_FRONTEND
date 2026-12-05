import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { RequireSession } from './RequireSession';

const sessionState = vi.hoisted(() => ({ value: { status: 'unavailable' } as Record<string, unknown> }));
vi.mock('./session', () => ({ useSession: () => sessionState.value, SESSION_QUERY_KEY: ['session', 'me'] }));
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useRouterState: () => ({ pathname: '/x', searchStr: '' }),
}));

const wrap = (ui: ReactNode) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

describe('RequireSession', () => {
  it('denies by default when the session is unavailable', () => {
    sessionState.value = { status: 'unavailable' };
    wrap(
      <RequireSession>
        <p>secret content</p>
      </RequireSession>,
    );
    expect(screen.queryByText('secret content')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Access unavailable');
  });

  it('shows nothing protected while the session is being checked or the server is unreachable', () => {
    sessionState.value = { status: 'checking' };
    const { unmount } = wrap(
      <RequireSession>
        <p>secret content</p>
      </RequireSession>,
    );
    expect(screen.queryByText('secret content')).not.toBeInTheDocument();
    unmount();
    sessionState.value = { status: 'error' };
    wrap(
      <RequireSession>
        <p>secret content</p>
      </RequireSession>,
    );
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText('secret content')).not.toBeInTheDocument();
  });

  it('renders children for an authenticated principal', () => {
    sessionState.value = { status: 'authenticated', principal: { displayName: 'A' } };
    wrap(<RequireSession>{(p) => <p>hello {p.displayName}</p>}</RequireSession>);
    expect(screen.getByText('hello A')).toBeInTheDocument();
  });
});
