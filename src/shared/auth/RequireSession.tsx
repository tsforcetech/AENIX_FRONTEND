import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, type ReactNode } from 'react';
import { Button } from '@/shared/ui/Button';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { SESSION_QUERY_KEY, useSession, type SessionPrincipal } from './session';

/** Deny-by-default route boundary. Renders children only for an authenticated session. */
export function RequireSession({
  children,
}: {
  children: ReactNode | ((principal: SessionPrincipal) => ReactNode);
}) {
  const session = useSession();
  const qc = useQueryClient();
  const location = useRouterState({ select: (s) => s.location });
  const navigate = useNavigate();
  const back = `${location.pathname}${location.searchStr ?? ''}`;
  const anonymous = session.status === 'anonymous';
  useEffect(() => {
    // Navigate once per transition to anonymous (a render-time <Navigate> re-fires every render).
    if (anonymous)
      void navigate({ to: '/login', search: back && back !== '/' ? { redirect: back } : {}, replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `back` is read at the moment of the transition
  }, [anonymous, navigate]);
  if (session.status === 'authenticated' && session.principal) {
    return <>{typeof children === 'function' ? children(session.principal) : children}</>;
  }
  if (anonymous) return null;
  if (session.status === 'checking') {
    return (
      <main id="main-content" className="mx-auto max-w-xl px-4 py-16">
        <StatusMessage kind="loading" title="Checking your session…" />
      </main>
    );
  }
  if (session.status === 'error') {
    return (
      <main id="main-content" className="mx-auto max-w-xl px-4 py-16 text-center">
        <StatusMessage
          kind="error"
          title="The AENIX server could not be reached"
          description="Your session could not be checked. Check your connection and try again."
        />
        <Button className="mt-4" onClick={() => void qc.invalidateQueries({ queryKey: SESSION_QUERY_KEY })}>
          Try again
        </Button>
      </main>
    );
  }
  return (
    <main id="main-content" className="mx-auto max-w-xl px-4 py-16">
      <StatusMessage
        kind="denied"
        title="Access unavailable"
        description={
          session.reason ?? 'Sign-in is not available. The runtime configuration could not be loaded.'
        }
      />
    </main>
  );
}
