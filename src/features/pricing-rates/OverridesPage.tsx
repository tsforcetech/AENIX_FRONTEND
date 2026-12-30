import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { SELF_APPROVAL_MESSAGE } from '@/shared/api/problem-details';
import { Badge, type Tone } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { ListPage, MobileMeta, numberLinkClass } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ErrorNote } from '@/features/master-data/master-ui';
import { useNames } from '@/features/ops-shared/LineGrid';
import { ActionDialog, d, dt, type ActionSpec } from '@/features/ops-shared/ops-ui';
import {
  CUSTOMER,
  SERVICE,
  money,
  useComGet,
  useComWrite,
  withQuery,
  words,
  type Paged,
} from '@/features/commercial/commercial-api';
import {
  OVERRIDES,
  OVERRIDE_APPROVE_PERM,
  OVERRIDE_PERM,
  type PriceOverride,
} from '@/features/commercial/price-override';

const PAGE = 25;
const TONE: Record<string, Tone> = { Requested: 'info', Approved: 'success', Rejected: 'danger' };
const label = (s: string) => (s === 'Requested' ? 'Waiting for approval' : words(s));

/** Readable for pricing.override or pricing.selling_rate.view (PricingEndpoints GET /overrides). */
export const OVERRIDES_VIEW = [OVERRIDE_PERM, 'pricing.selling_rate.view'];

/**
 * BE-153 — "Price overrides": requests for a price different from the customer's agreed rate.
 * GET /api/v1/pricing/overrides?status&page; Approve / Reject (reason required) need
 * pricing.override.approve. A decided request answers 409; the server decides who may approve.
 * BE-153 / C8: the requester (actorUserId = the signed-in user) cannot approve their own request — Approve
 * is disabled with the reason and the server's 403 PriceOverrideSelfApprovalForbidden says the same.
 * Reject stays available.
 */
export function OverridesPage() {
  const { principal } = useSession();
  const can = (p: string) => hasPermission(principal, p);
  const allowed = OVERRIDES_VIEW.some(can);
  const approver = can(OVERRIDE_APPROVE_PERM);
  const [status, setStatus] = useState('Requested');
  const [page, setPage] = useState(1);
  const q = useComGet<Paged<PriceOverride>>(
    withQuery(OVERRIDES, { status, page: String(page), pageSize: String(PAGE) }),
    allowed,
  );
  const customers = useNames(CUSTOMER);
  const services = useNames(SERVICE);
  const write = useComWrite();
  const [action, setAction] = useState<ActionSpec>();
  if (!allowed)
    return (
      <div>
        <PageHeader title="Price overrides" />
        <StatusMessage kind="denied" title="You do not have permission to view price overrides" />
      </div>
    );
  const decide = (o: PriceOverride, approve: boolean): ActionSpec => ({
    title: approve ? 'Approve the price' : 'Reject the price',
    description: `${money(o.proposedRate, o.currency)} instead of the agreed ${money(o.originalRate, o.currency)} per ${o.uom}. Reason given: ${o.overrideReason}`,
    schema: 'PricingOverrideDecisionRequest',
    include: approve ? ['approvalReference', 'reason'] : ['reason'],
    required: approve ? [] : ['reason'],
    labels: { approvalReference: 'Approval reference', reason: approve ? 'Note' : 'Reason' },
    path: `${OVERRIDES}/${encodeURIComponent(o.id)}/${approve ? 'approve' : 'reject'}`,
    submitLabel: approve ? 'Approve' : 'Reject',
    done: approve ? 'Price approved' : 'Price rejected',
    tone: approve ? undefined : 'danger',
  });
  const items = q.data?.items ?? [];
  /** The signed-in user asked for this price: another approver must approve it. */
  const own = (r: PriceOverride) => !!principal && r.actorUserId === principal.userId;
  return (
    <ListPage
      title="Price overrides"
      description="Requests to quote a price different from the customer's agreed rate. An approved price is applied on the quotation line."
      views={[
        { value: 'Requested', label: 'Waiting for approval' },
        { value: 'Approved', label: 'Approved' },
        { value: 'Rejected', label: 'Rejected' },
        { value: '', label: 'All price overrides' },
      ]}
      view={status}
      onView={(v) => {
        setPage(1);
        setStatus(v);
      }}
    >
      {q.error ? <ErrorNote error={q.error} /> : null}
      <DataTable
        caption="Price overrides"
        rows={items}
        loading={q.isPending}
        rowKey={(r) => r.id}
        emptyTitle={status === 'Requested' ? 'Nothing waiting for approval' : 'No price overrides'}
        columns={[
          { key: 'w', header: 'Requested', hideOnMobile: true, cell: (r) => dt(r.createdAtUtc) },
          {
            key: 'doc',
            header: 'Document',
            cell: (r) => (
              <div>
                {r.sourceDocumentType === 'Quotation' ? (
                  <Link
                    to="/crm/quotations/$id"
                    params={{ id: r.sourceDocumentId }}
                    className={numberLinkClass}
                  >
                    Open quotation
                  </Link>
                ) : (
                  words(r.sourceDocumentType)
                )}
                {principal && r.actorUserId === principal.userId ? (
                  <span className="block text-caption text-fg-muted">Requested by you</span>
                ) : null}
                <MobileMeta>
                  {d(r.customerId ? customers[r.customerId] : null)} · {label(r.status)}
                </MobileMeta>
              </div>
            ),
          },
          {
            key: 'c',
            header: 'Customer',
            hideOnMobile: true,
            cell: (r) => d(r.customerId ? customers[r.customerId] : null),
          },
          {
            key: 's',
            header: 'Service',
            hideOnMobile: true,
            cell: (r) => d(r.serviceId ? services[r.serviceId] : null),
          },
          {
            key: 'o',
            header: 'Agreed rate',
            align: 'right',
            hideOnMobile: true,
            cell: (r) => `${money(r.originalRate, r.currency)} / ${r.uom}`,
          },
          {
            key: 'p',
            header: 'Proposed price',
            align: 'right',
            cell: (r) => `${money(r.proposedRate, r.currency)} / ${r.uom}`,
          },
          {
            key: 'r',
            header: 'Reason',
            hideOnMobile: true,
            cell: (r) => (
              <div className="max-w-xs">
                {r.overrideReason}
                {r.decisionReason ? (
                  <span className="block text-caption text-fg-muted">Decision: {r.decisionReason}</span>
                ) : null}
              </div>
            ),
          },
          {
            key: 'st',
            header: 'Status',
            cell: (r) => (
              <Badge tone={TONE[r.status] ?? 'neutral'}>
                {r.consumedByDocumentId ? 'Applied' : label(r.status)}
              </Badge>
            ),
          },
          {
            key: 'act',
            header: <span className="sr-only">Decision</span>,
            align: 'right',
            cell: (r) =>
              approver && r.status === 'Requested' ? (
                <div className="flex flex-wrap items-center justify-end gap-1">
                  {own(r) ? (
                    <span className="text-caption text-fg-muted" id={`self-${r.id}`}>
                      {SELF_APPROVAL_MESSAGE}
                    </span>
                  ) : null}
                  <Button
                    size="sm"
                    aria-label={`Approve ${money(r.proposedRate, r.currency)}`}
                    disabled={own(r)}
                    aria-describedby={own(r) ? `self-${r.id}` : undefined}
                    title={own(r) ? SELF_APPROVAL_MESSAGE : undefined}
                    onClick={() => {
                      write.reset();
                      setAction(decide(r, true));
                    }}
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label={`Reject ${money(r.proposedRate, r.currency)}`}
                    onClick={() => {
                      write.reset();
                      setAction(decide(r, false));
                    }}
                  >
                    Reject
                  </Button>
                </div>
              ) : null,
          },
        ]}
        footer={
          q.data ? (
            <Pagination page={page} pageSize={PAGE} total={q.data.totalCount} onPageChange={setPage} />
          ) : null
        }
      />
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </ListPage>
  );
}
