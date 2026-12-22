import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { SelectField } from '@/shared/ui/Field';
import { formatDateTime } from '@/shared/utils/format';
import { PostConfirm, type PostSpec } from '@/features/notifications/PostConfirm';
import {
  AUTO,
  AUTO_KEY,
  OUTBOX_EVENT_LABEL,
  OUTBOX_STATUSES,
  OUTBOX_STATUS_LABEL,
  PERM,
  outboxCanRetry,
  outboxEventLabel,
  useAutoGet,
  type HandlerCatalogueItem,
  type OutboxMessage,
} from './automation-api';

const PAGE_SIZE = 50;

function Pager({ page, count, onPage }: { page: number; count: number; onPage: (p: number) => void }) {
  if (page <= 1 && count < PAGE_SIZE) return null;
  return (
    <div className="flex items-center justify-between border-t border-border-subtle px-5 py-3 text-caption text-fg-muted">
      <span>Page {page}</span>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button size="sm" variant="secondary" disabled={count < PAGE_SIZE} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

const outboxTone = (s: string) =>
  s === 'Processed' || s === 'Dispatched'
    ? 'success'
    : s === 'Failed' || s === 'DeadLettered' || s === 'Quarantined'
      ? 'danger'
      : s === 'RetryScheduled'
        ? 'warning'
        : 'info';

/** BE-086: system events waiting to be sent (transactional outbox), with a guarded retry. */
export function OutboxTab() {
  const { principal } = useSession();
  const canRetry = hasPermission(principal, PERM.executionsRetry);
  const [status, setStatus] = useState('');
  const [eventType, setEventType] = useState('');
  const [page, setPage] = useState(1);
  const list = useAutoGet<OutboxMessage[]>(`${AUTO}/outbox`, true, {
    status: status || undefined,
    eventType: eventType || undefined,
    page,
    pageSize: PAGE_SIZE,
  });
  const [retry, setRetry] = useState<PostSpec>();
  const rows = list.data ?? [];
  return (
    <Card>
      <div className="flex flex-wrap gap-3 px-5 pt-5">
        <SelectField
          label="Status"
          className="w-52"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'All' },
            ...OUTBOX_STATUSES.map((s) => ({ value: s, label: OUTBOX_STATUS_LABEL[s] ?? s })),
          ]}
        />
        <SelectField
          label="Event"
          className="w-64"
          value={eventType}
          onChange={(e) => {
            setEventType(e.target.value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'All events' },
            ...Object.entries(OUTBOX_EVENT_LABEL).map(([value, label]) => ({ value, label })),
          ]}
        />
      </div>
      <p className="px-5 pt-2 text-caption text-fg-muted">
        Events recorded with each business change and sent by the background service. Retry only puts a failed
        event back in the queue; it never re-runs the business change.
      </p>
      <div className="mt-3">
        <DataTable
          caption="System events (outbox)"
          rows={list.data}
          loading={list.isPending}
          error={list.error}
          onRetry={() => void list.refetch()}
          rowKey={(m) => m.id}
          emptyTitle={status || eventType ? 'No events match' : 'No system events'}
          emptyDescription="Events appear here when documents are issued, emails are queued and similar."
          columns={[
            {
              key: 'e',
              header: 'Event',
              cell: (m) => (
                <span>
                  <span className="font-medium">{outboxEventLabel(m.eventType)}</span>
                  {m.aggregateType ? (
                    <span className="block text-caption text-fg-muted">
                      {m.aggregateType.replace(/([a-z])([A-Z])/g, '$1 $2')}
                    </span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 's',
              header: 'Status',
              cell: (m) => (
                <Badge tone={outboxTone(m.status)}>{OUTBOX_STATUS_LABEL[m.status] ?? m.status}</Badge>
              ),
            },
            {
              key: 'r',
              header: 'Tries',
              align: 'right',
              hideOnMobile: true,
              cell: (m) => (
                <span className="tabular-nums">
                  {m.retryCount} / {m.maxRetries}
                </span>
              ),
            },
            {
              key: 't',
              header: 'Created',
              hideOnMobile: true,
              cell: (m) => (
                <span>
                  {formatDateTime(m.createdAtUtc)}
                  {m.lastError ? (
                    <span className="block max-w-72 truncate text-caption text-danger" title={m.lastError}>
                      {m.lastError}
                    </span>
                  ) : m.nextAttemptAtUtc ? (
                    <span className="block text-caption text-fg-muted">
                      Next try {formatDateTime(m.nextAttemptAtUtc)}
                    </span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'a',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              cell: (m) =>
                canRetry && outboxCanRetry(m.status) ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<RotateCcw aria-hidden="true" />}
                    aria-label={`Retry: ${outboxEventLabel(m.eventType)}`}
                    onClick={() =>
                      setRetry({
                        title: 'Put this event back in the queue?',
                        message: `“${outboxEventLabel(m.eventType)}” is sent again by the background service. Its try count starts again.`,
                        confirm: 'Retry',
                        path: `${AUTO}/outbox/${encodeURIComponent(m.id)}/retry`,
                        done: 'Event queued again',
                        conflict:
                          'This event cannot be retried — it has already been sent or is being sent now.',
                      })
                    }
                  >
                    Retry
                  </Button>
                ) : null,
            },
          ]}
          footer={<Pager page={page} count={rows.length} onPage={setPage} />}
        />
      </div>
      <PostConfirm spec={retry} onClose={() => setRetry(undefined)} writeKey={AUTO_KEY} />
    </Card>
  );
}

/** BE-088: the kinds of background work the server supports, and how each is guarded. Read-only. */
export function HandlersTab() {
  const list = useAutoGet<HandlerCatalogueItem[]>(`${AUTO}/handlers`);
  return (
    <Card>
      <p className="px-5 pt-5 text-body-s text-fg-muted">
        What the background service can do on this server. Work that affects finance or needs approval is
        never started from this monitor.
      </p>
      <div className="mt-3">
        <DataTable
          caption="Kinds of background work"
          rows={list.data}
          loading={list.isPending}
          error={list.error}
          onRetry={() => void list.refetch()}
          rowKey={(h) => h.handlerKey}
          emptyTitle="No kinds of work reported"
          columns={[
            {
              key: 'n',
              header: 'Work',
              cell: (h) => (
                <span>
                  <span className="font-medium">{h.displayName}</span>
                  <span className="block text-caption text-fg-muted">{h.category}</span>
                </span>
              ),
            },
            {
              key: 'f',
              header: 'Guards',
              cell: (h) => (
                <span className="flex flex-wrap gap-1">
                  {h.isEnabledInConfiguration ? (
                    <Badge tone="success">Switched on</Badge>
                  ) : (
                    <Badge>Switched off</Badge>
                  )}
                  {h.affectsFinance ? <Badge tone="warning">Affects finance</Badge> : null}
                  {h.requiresExplicitApproval ? <Badge tone="info">Needs approval</Badge> : null}
                </span>
              ),
            },
            {
              key: 'p',
              header: 'Needs',
              hideOnMobile: true,
              cell: (h) =>
                h.supportedSourceResourceType
                  ? `A ${h.supportedSourceResourceType.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()} to work on`
                  : h.payloadSchemaDescription && h.payloadSchemaDescription !== '{}'
                    ? 'Settings when started'
                    : 'Nothing extra',
            },
          ]}
        />
      </div>
    </Card>
  );
}
