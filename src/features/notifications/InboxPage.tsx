import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import { ArrowRight, Check, CheckCheck, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { userMessageFor } from '@/shared/api/problem-details';
import { Badge } from '@/shared/ui/Badge';
import { Button, ButtonLink } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { useToast } from '@/shared/ui/Toast';
import { formatDateTime, formatRelative } from '@/shared/utils/format';
import { ErrorNote } from '@/features/master-data/master-ui';
import {
  NOTIF,
  notificationHref,
  useMarkAllRead,
  useMarkRead,
  useNotifGet,
  useUnreadCount,
  words,
  type InternalNotification,
} from './notifications-api';

const PAGE_SIZE = 20;

/** The signed-in user's notification inbox (FE-INT-07-A): all / unread, mark read, open the record. */
export function InboxPage() {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [page, setPage] = useState(1);
  const list = useNotifGet<InternalNotification[]>(NOTIF, true, {
    unreadOnly: filter === 'unread' ? true : undefined,
    page,
    pageSize: PAGE_SIZE,
  });
  const count = useUnreadCount(true);
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const toast = useToast();
  const unread = count.data?.unreadCount ?? 0;
  const rows = list.data ?? [];
  const hasNext = rows.length === PAGE_SIZE;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Notifications"
        description="Messages about your work. Unread ones are marked with a dot."
        actions={
          <>
            <ButtonLink
              to="/notifications/preferences"
              variant="secondary"
              icon={<SlidersHorizontal aria-hidden="true" />}
            >
              Preferences
            </ButtonLink>
            <Button
              icon={<CheckCheck aria-hidden="true" />}
              disabled={!unread}
              busy={markAll.isPending}
              onClick={() =>
                markAll.mutate(undefined, {
                  onSuccess: (r) =>
                    toast({
                      title: r?.markedCount
                        ? `${r.markedCount} notification${r.markedCount === 1 ? '' : 's'} marked as read`
                        : 'All notifications marked as read',
                    }),
                  onError: (e) => toast({ title: userMessageFor(e) }),
                })
              }
            >
              Mark all as read
            </Button>
          </>
        }
      />
      <Card>
        <div className="px-5 pt-3">
          <Tabs
            label="Show"
            value={filter}
            onChange={(v) => {
              setFilter(v as 'all' | 'unread');
              setPage(1);
            }}
            items={[
              { value: 'all', label: 'All' },
              { value: 'unread', label: 'Unread', count: count.data ? unread : undefined },
            ]}
          />
        </div>
        {list.isError ? (
          <div className="p-5">
            <ErrorNote error={list.error} />
          </div>
        ) : list.isPending ? (
          <div className="p-5">
            <StatusMessage kind="loading" title="Loading your notifications…" />
          </div>
        ) : rows.length === 0 ? (
          <div className="p-5">
            <StatusMessage
              kind="empty"
              title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
              description={
                filter === 'unread'
                  ? 'You have read everything. Switch to “All” to see earlier messages.'
                  : 'When something needs your attention — a report is ready, a document is about to expire — it appears here.'
              }
            />
          </div>
        ) : (
          <ul aria-label="Notifications" className="divide-y divide-border-subtle">
            {rows.map((n) => {
              const href = notificationHref(n);
              return (
                <li key={n.id} className={clsx('flex gap-3 px-5 py-4', !n.isRead && 'bg-brand-subtle/30')}>
                  <span
                    aria-hidden="true"
                    className={clsx(
                      'mt-2 size-2 shrink-0 rounded-full',
                      n.isRead ? 'bg-transparent' : 'bg-brand',
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className={clsx('text-body-s text-fg', !n.isRead && 'font-semibold')}>
                        {n.title}
                      </span>
                      {n.isRead ? null : <Badge tone="brand">Unread</Badge>}
                      {n.priority && n.priority !== 'Normal' ? (
                        <Badge tone={/high|urgent|critical/i.test(n.priority) ? 'danger' : 'neutral'}>
                          {words(n.priority)} priority
                        </Badge>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-body-s text-fg-secondary">{n.message}</p>
                    <p className="mt-1 text-caption text-fg-muted">
                      {words(n.category)} ·{' '}
                      <time dateTime={n.createdAtUtc} title={formatDateTime(n.createdAtUtc)}>
                        {formatRelative(n.createdAtUtc)}
                      </time>
                      {n.isRead && n.readAtUtc ? ` · read ${formatDateTime(n.readAtUtc)}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-start">
                    {href ? (
                      <Link
                        to={href}
                        onClick={() => (n.isRead ? undefined : markRead.mutate(n.id))}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-3 text-caption font-medium text-fg hover:bg-surface-muted"
                        aria-label={`Open ${n.title}`}
                      >
                        Open <ArrowRight aria-hidden="true" className="size-3.5" />
                      </Link>
                    ) : null}
                    {n.isRead ? null : (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Check aria-hidden="true" />}
                        aria-label={`Mark as read: ${n.title}`}
                        busy={markRead.isPending && markRead.variables === n.id}
                        onClick={() =>
                          markRead.mutate(n.id, { onError: (e) => toast({ title: userMessageFor(e) }) })
                        }
                      >
                        Mark as read
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {page > 1 || hasNext ? (
          <div className="flex items-center justify-between border-t border-border-subtle px-5 py-3 text-caption text-fg-muted">
            <span>Page {page}</span>
            <div className="flex gap-1">
              <button
                type="button"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="grid size-8 place-items-center rounded-md border border-border bg-surface hover:bg-surface-muted disabled:opacity-40"
              >
                <ChevronLeft aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Next page"
                disabled={!hasNext}
                onClick={() => setPage((p) => p + 1)}
                className="grid size-8 place-items-center rounded-md border border-border bg-surface hover:bg-surface-muted disabled:opacity-40"
              >
                <ChevronRight aria-hidden="true" className="size-4" />
              </button>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
