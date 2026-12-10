import { Link, useNavigate } from '@tanstack/react-router';
import clsx from 'clsx';
import { Bell, Check } from 'lucide-react';
import type { SessionPrincipal } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { usePopover } from '@/shared/layout/usePopover';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { userMessageFor } from '@/shared/api/problem-details';
import { formatRelative } from '@/shared/utils/format';
import {
  NOTIF,
  PERM,
  notificationHref,
  useMarkAllRead,
  useMarkRead,
  useNotifGet,
  useUnreadCount,
  type InternalNotification,
} from './notifications-api';

const LATEST = 8;

/**
 * Production notification bell (FE-INT-07-A): unread count (polled every minute and on focus), the
 * latest notifications, mark one / all read, and a link to the inbox. Only for staff who hold
 * `notifications.view`; the server decides what each user may see.
 */
export function NotificationBell({ principal }: { principal: SessionPrincipal }) {
  const allowed = principal.actorType === 'staff' && hasPermission(principal, PERM.view);
  if (!allowed) return null;
  return <Bellbox />;
}

function Bellbox() {
  const { open, setOpen, ref } = usePopover();
  const count = useUnreadCount(true);
  const latest = useNotifGet<InternalNotification[]>(NOTIF, open, { page: 1, pageSize: LATEST });
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const toast = useToast();
  const navigate = useNavigate();
  const unread = count.data?.unreadCount ?? 0;
  const items = latest.data ?? [];

  const openItem = (n: InternalNotification) => {
    const href = notificationHref(n);
    if (!n.isRead) markRead.mutate(n.id);
    setOpen(false);
    void navigate({ to: href ?? '/notifications' });
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(!open)}
        className="relative grid size-10 place-items-center rounded-lg text-fg-secondary hover:bg-surface-muted hover:text-fg"
      >
        <Bell aria-hidden="true" className="size-5" strokeWidth={1.8} />
        {unread ? (
          <span
            aria-hidden="true"
            data-testid="unread-badge"
            className="absolute right-1 top-1 min-w-4 rounded-full bg-brand px-1 text-center text-[10px] font-semibold leading-4 text-brand-fg ring-2 ring-surface"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="Latest notifications"
          className="absolute right-0 z-40 mt-2 w-[24rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-4 py-3">
            <p className="text-body-s font-semibold">
              Notifications{unread ? <span className="ml-1 text-fg-muted">({unread} unread)</span> : null}
            </p>
            <button
              type="button"
              disabled={!unread || markAll.isPending}
              onClick={() =>
                markAll.mutate(undefined, {
                  onSuccess: () => toast({ title: 'All notifications marked as read' }),
                  onError: (e) => toast({ title: userMessageFor(e) }),
                })
              }
              className="text-caption font-medium text-brand hover:underline disabled:cursor-not-allowed disabled:text-fg-muted disabled:no-underline"
            >
              Mark all as read
            </button>
          </div>
          {latest.isPending ? (
            <p className="px-4 py-8 text-center text-body-s text-fg-muted">Loading…</p>
          ) : latest.isError ? (
            <div className="p-3">
              <StatusMessage kind="error" title={userMessageFor(latest.error)} />
            </div>
          ) : items.length === 0 ? (
            <p className="px-4 py-8 text-center text-body-s text-fg-muted">
              You are all caught up. New notifications will appear here.
            </p>
          ) : (
            <ul className="max-h-96 overflow-y-auto" aria-label="Latest notifications">
              {items.map((n) => (
                <li
                  key={n.id}
                  className="flex items-start gap-2 border-b border-border-subtle px-4 py-3 last:border-0 hover:bg-canvas"
                >
                  <span
                    aria-hidden="true"
                    className={clsx(
                      'mt-1.5 size-2 shrink-0 rounded-full',
                      n.isRead ? 'bg-transparent' : 'bg-brand',
                    )}
                  />
                  <button type="button" onClick={() => openItem(n)} className="min-w-0 flex-1 text-left">
                    <span className="block text-body-s font-medium text-fg">
                      {n.title}
                      {n.isRead ? null : <span className="sr-only"> (unread)</span>}
                    </span>
                    <span className="line-clamp-2 block text-caption text-fg-muted">{n.message}</span>
                    <span className="mt-0.5 block text-[11px] text-fg-muted">
                      {formatRelative(n.createdAtUtc)}
                    </span>
                  </button>
                  {n.isRead ? null : (
                    <button
                      type="button"
                      aria-label={`Mark “${n.title}” as read`}
                      title="Mark as read"
                      disabled={markRead.isPending && markRead.variables === n.id}
                      onClick={() => markRead.mutate(n.id)}
                      className="grid size-7 shrink-0 place-items-center rounded-md text-fg-muted hover:bg-surface-muted hover:text-fg"
                    >
                      <Check aria-hidden="true" className="size-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-border-subtle px-4 py-2.5 text-center">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="text-caption font-medium text-brand hover:underline"
            >
              View all notifications
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
