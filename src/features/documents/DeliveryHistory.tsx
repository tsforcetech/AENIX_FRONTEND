import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/shared/api/http';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { formatDateTime } from '@/shared/utils/format';
import { deliveryState } from '@/features/notifications/delivery-state';
import { PostConfirm, type PostSpec } from '@/features/notifications/PostConfirm';
import { DOCS, PERM, docKeys, useDocCan, type DeliveryRequest } from './documents-api';

/**
 * BE-071: email deliveries of one document (GET /documents/deliveries?artifactId=), with a guarded
 * retry for failed ones only (POST /documents/deliveries/{id}/retry). Queued, accepted by the provider,
 * delivered and "outcome unknown" are shown distinctly; the server refuses (409) a retry of a delivery
 * that was sent, is being sent or holds an active lease.
 */
export function DeliveryHistory({ artifactId }: { artifactId: string }) {
  const can = useDocCan();
  const [retry, setRetry] = useState<PostSpec>();
  const q = useQuery({
    queryKey: [...docKeys.all, 'deliveries', artifactId],
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      api.get<{ items: DeliveryRequest[]; totalCount: number | string }>(`${DOCS}/deliveries`, {
        signal,
        query: { artifactId, page: 1, pageSize: 50 },
      }),
  });
  return (
    <Card>
      <CardHeader title="Email deliveries" description="Every time this document was sent by email." />
      <DataTable
        caption="Email deliveries"
        rows={q.data?.items}
        loading={q.isPending}
        error={q.error}
        onRetry={() => void q.refetch()}
        rowKey={(r) => r.id}
        emptyTitle="Not sent by email yet"
        columns={[
          { key: 'to', header: 'To', cell: (r) => r.intendedRecipientEmail },
          {
            key: 's',
            header: 'Status',
            cell: (r) => {
              const st = deliveryState(r.normalizedStatus ?? r.deliveryStatus);
              return (
                <span title={st.note}>
                  <Badge tone={st.tone}>{st.label}</Badge>
                  {r.failureReason ? (
                    <span
                      className="block max-w-72 truncate text-caption text-danger"
                      title={r.failureReason}
                    >
                      {r.failureReason}
                    </span>
                  ) : st.ambiguous ? (
                    <span className="block text-caption text-fg-muted">{st.note}</span>
                  ) : null}
                </span>
              );
            },
          },
          {
            key: 'n',
            header: 'Tries',
            align: 'right',
            hideOnMobile: true,
            cell: (r) => <span className="tabular-nums">{r.attemptCount}</span>,
          },
          {
            key: 't',
            header: 'Requested',
            hideOnMobile: true,
            cell: (r) => (
              <span>
                {formatDateTime(r.requestedAtUtc)}
                {r.lastAttemptAtUtc ? (
                  <span className="block text-caption text-fg-muted">
                    Last try {formatDateTime(r.lastAttemptAtUtc)}
                  </span>
                ) : null}
              </span>
            ),
          },
          {
            key: 'a',
            header: <span className="sr-only">Actions</span>,
            align: 'right',
            cell: (r) =>
              can(PERM.deliver) && deliveryState(r.normalizedStatus ?? r.deliveryStatus).canRetry ? (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<RotateCcw aria-hidden="true" />}
                  aria-label={`Retry email to ${r.intendedRecipientEmail}`}
                  onClick={() =>
                    setRetry({
                      title: 'Send this email again?',
                      message: `The document is queued to be emailed to ${r.intendedRecipientEmail} again. Only failed emails can be retried.`,
                      confirm: 'Retry',
                      path: `${DOCS}/deliveries/${encodeURIComponent(r.id)}/retry`,
                      done: 'Email queued again',
                      conflict:
                        'This email cannot be retried — it was already sent, is being sent now, or its outcome must be checked first.',
                    })
                  }
                >
                  Retry
                </Button>
              ) : null,
          },
        ]}
      />
      <PostConfirm spec={retry} onClose={() => setRetry(undefined)} writeKey={docKeys.all} />
    </Card>
  );
}
