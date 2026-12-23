import { Link, useRouterState } from '@tanstack/react-router';
import { CircleHelp } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/shared/ui/Dialog';
import type { HelpScreen } from './help-content';
import { helpFor } from './help-routes';

/** One screen's help: where it is, what it does, the steps and the permission. */
export function HelpScreenBody({ s }: { s: HelpScreen }) {
  return (
    <div className="space-y-3 text-body-s">
      <p className="text-fg-muted">
        <span className="font-semibold text-fg">Open:</span> {s.p}
      </p>
      <p>{s.w}</p>
      <ol className="list-decimal space-y-1 pl-5">
        {s.s.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ol>
      <p className="inline-block rounded-full bg-brand/10 px-3 py-1 text-caption text-brand">
        Permission: {s.perm}
      </p>
    </div>
  );
}

/** Top-bar "?" button: help for the screen the user is on, with a link to the full guide. */
export function HelpButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const help = helpFor(pathname);
  return (
    <>
      <button
        type="button"
        aria-label="Help for this screen"
        title="Help for this screen"
        onClick={() => setOpen(true)}
        className={className}
      >
        <CircleHelp aria-hidden="true" className="size-5" strokeWidth={1.8} />
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={help ? `Help: ${help.n}` : 'Help'}
        variant="drawer"
        size="lg"
        footer={
          <Link
            to="/help"
            onClick={() => setOpen(false)}
            className="text-body-s font-medium text-brand hover:underline"
          >
            Open the full help guide
          </Link>
        }
      >
        {help ? (
          <HelpScreenBody s={help} />
        ) : (
          <p className="text-body-s">
            There is no help entry for this screen yet. The full help guide covers every module.
          </p>
        )}
        <div className="mt-6 rounded-lg bg-surface-muted p-3 text-caption text-fg-secondary">
          A button is missing? The app shows only what your role allows. An administrator can grant the
          permission under Settings → Roles &amp; permissions.
        </div>
      </Dialog>
    </>
  );
}
