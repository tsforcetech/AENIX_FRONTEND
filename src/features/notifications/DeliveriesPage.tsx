import { useState } from 'react';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { Badge } from '@/shared/ui/Badge';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Tabs } from '@/shared/ui/Tabs';
import { formatDateTime } from '@/shared/utils/format';
import { ActionDialog, useOpsWrite, type ActionSpec } from '@/features/ops-shared/ops-ui';
import {
  DELIVERY_STATUSES,
  NOTIF,
  NOTIF_KEY,
  PERM,
  RECONCILE_OUTCOMES,
  channelLabel,
  useCan,
  useNotifGet,
  type NotificationDelivery,
} from './notifications-api';
import { deliveryState } from './delivery-state';
import { PostConfirm, type PostSpec } from './PostConfirm';

const PAGE_SIZE = 50;
const OUTCOME_LABEL: Record<string, string> = {
  Delivered: 'Delivered',
  AcceptedByProvider: 'Accepted by provider',
  Failed: 'Failed',
};

/**
 * Administration: external delivery log (email and other channels) with reconcile for deliveries whose
 * outcome is unknown (FE-INT-07-A). Message bodies are never shown — only the safe summary.
 */
export function DeliveriesPage() {
  const can = useCan();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const list = useNotifGet<NotificationDelivery[]>(`${NOTIF}/deliveries`, true, {
    status: status || undefined,
    page,
    pageSize: PAGE_SIZE,
  });
  const write = useOpsWrite(NOTIF_KEY);
  const [action, setAction] = useState<ActionSpec>();
  const [retry, setRetry] = useState<PostSpec>();
  const rows = list.data ?? [];

  const reconcile = (d: NotificationDelivery): ActionSpec => ({
    title: 'Confirm what happened to this message',
    description: `The provider did not confirm whether “${d.subject}” reached ${d.recipientAddress}. Record the outcome after checking with the provider. This cannot be changed later.`,
    schema: 'ReconcileExternalDeliveryRequest',
    include: ['resolvedStatus', 'providerReference', 'notes'],
    options: {
      resolvedStatus: RECONCILE_OUTCOMES.map((o) => ({ value: o, label: OUTCOME_LABEL[o] ?? o })),
    },
    labels: { resolvedStatus: 'Outcome', providerReference: 'Provider reference', notes: 'Notes' },
    hints: { providerReference: 'The message id from the provider, if you have it.' },
    path: `${NOTIF}/deliveries/${encodeURIComponent(d.id)}/reconcile`,
    submitLabel: 'Record outcome',
    cancelLabel: 'Not now',
    done: 'Delivery outcome recorded',
  });

  return (
    <div>
      <PageHeader
        title="Notification deliveries"
        description="Messages sent outside the app (email and other channels) and whether they arrived."
        crumbs={[{ label: 'Administration' }, { label: 'Notification deliveries' }]}
      />
      <Card>
        <div className="px-5 pt-3">
          <Tabs
            label="Delivery status"
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            items={[
              { value: '', label: 'All' },
              ...DELIVERY_STATUSES.map((s) => ({
                value: s,
                label: deliveryState(s).label,
              })),
            ]}
          />
        </div>
        <DataTable
          caption="Notification deliveries"
          rows={list.data}
          loading={list.isPending}
          error={list.error}
          onRetry={() => void list.refetch()}
          rowKey={(d) => d.id}
          emptyTitle={status ? 'No deliveries with this status' : 'No deliveries yet'}
          emptyDescription="Messages appear here when the system sends an email or other external notification."
          columns={[
            {
              key: 'msg',
              header: 'Message',
              cell: (d) => (
                <span>
                  <span className="font-medium">{d.subject || '(no subject)'}</span>
                  <span className="block text-caption text-fg-muted">{d.safeSummary}</span>
                </span>
              ),
            },
            {
              key: 'to',
              header: 'To',
              cell: (d) => (
                <span>
                  {d.recipientAddress}
                  <span className="block text-caption text-fg-muted">{channelLabel(d.channel)}</span>
                </span>
              ),
            },
            {
              key: 'st',
              header: 'Status',
              cell: (d) => {
                const st = deliveryState(d.deliveryStatus);
                return (
                  <span title={st.note}>
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </span>
                );
              },
            },
            {
              key: 'att',
              header: 'Attempts',
              align: 'right',
              hideOnMobile: true,
              cell: (d) => <span className="tabular-nums">{d.attemptCount}</span>,
            },
            {
              key: 'when',
              header: 'Sent',
              hideOnMobile: true,
              cell: (d) => (
                <span>
                  {formatDateTime(d.lastAttemptAtUtc ?? d.createdAtUtc)}
                  {d.lastError ? (
                    <span className="block max-w-64 truncate text-caption text-danger" title={d.lastError}>
                      {d.lastError}
                    </span>
                  ) : d.reconciliationNotes ? (
                    <span className="block text-caption text-fg-muted">{d.reconciliationNotes}</span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'act',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              cell: (d) =>
                !can(PERM.deliveriesReconcile) ? null : d.deliveryStatus === 'Ambiguous' ? (
                  <Button size="sm" variant="secondary" onClick={() => setAction(reconcile(d))}>
                    Record outcome
                  </Button>
                ) : deliveryState(d.deliveryStatus).canRetry ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setRetry({
                        title: 'Send this message again?',
                        message: `“${d.subject || 'This message'}” to ${d.recipientAddress} is queued to be sent again. Only failed messages can be retried.`,
                        confirm: 'Retry',
                        path: `${NOTIF}/deliveries/${encodeURIComponent(d.id)}/retry`,
                        done: 'Message queued to be sent again',
                        conflict:
                          'This message cannot be retried now — it was already sent, is being sent, or needs checking first.',
                      })
                    }
                  >
                    Retry
                  </Button>
                ) : null,
            },
          ]}
          footer={
            page > 1 || rows.length === PAGE_SIZE ? (
              <div className="flex items-center justify-between border-t border-border-subtle px-5 py-3 text-caption text-fg-muted">
                <span>Page {page}</span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={rows.length < PAGE_SIZE}
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : undefined
          }
        />
      </Card>
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
      <PostConfirm spec={retry} onClose={() => setRetry(undefined)} writeKey={NOTIF_KEY} />
    </div>
  );
}
