import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { Bell, ClipboardCheck, FileText, MessageSquareWarning, Truck, Wallet } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { SelectField, TextareaField, TextField } from '@/shared/ui/Field';
import { KpiCard } from '@/shared/ui/KpiCard';
import { DocRef, Money } from '@/shared/ui/Money';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { isProblemDetailsError } from '@/shared/api/problem-details';
import { formatDate, formatNumber } from '@/shared/utils/format';
import { newIdempotencyKey } from '@/features/ops-shared/ops-ui';
import { PickField } from '@/features/master-data/master-ui';
import {
  PORTAL,
  PP,
  qs,
  usePortalCan,
  usePortalGet,
  usePortalWrite,
  type Paged,
  type ReleaseOrder,
  type VendorAuthorizedWarehouse,
  type VendorDashboard,
  type VendorJob,
  type VendorPayment,
  type VendorPo,
} from './portal-api';
import {
  grnFormProblems,
  grnUploadBody,
  grnUploadRefusal,
  num,
  uploadProblem,
  vendorJobKey,
  warehouseRelationText,
  WORK_STATUSES,
  type GrnForm,
} from './portal-logic';
import {
  CellLink,
  ConfirmDialog,
  FileField,
  FormDialog,
  PagedTable,
  PortalError,
  PortalPage,
  formGrid,
  orNull,
  type ConfirmSpec,
} from './portal-ui';
import { useAttachment } from './SharedPages';
import { StatementView } from './CustomerLive';

const K = 'vendor' as const;
const V = `${PORTAL}/vendor`;
const n0 = (v: unknown) => formatNumber(num(v), 0);
const qty = (v: unknown) => formatNumber(num(v));
const WORK_LABEL: Record<string, string> = {
  InProgress: 'In progress',
  Completed: 'Completed',
  Delayed: 'Delayed',
};

// ---------------------------------------------------------------- dashboard
export function VendorDashboardPage() {
  const can = usePortalCan();
  const q = usePortalGet<VendorDashboard>(`${V}/dashboard`, can(PP.v.dashboard));
  const links = [
    { to: '/vendor-portal/purchase-orders', label: 'Purchase orders', icon: FileText, perm: PP.v.poView },
    { to: '/vendor-portal/jobs', label: 'Jobs', icon: Truck, perm: PP.v.job },
    { to: '/vendor-portal/invoices', label: 'Submit an invoice', icon: ClipboardCheck, perm: PP.v.invoice },
    { to: '/vendor-portal/payments', label: 'Payments', icon: Wallet, perm: PP.v.payment },
    {
      to: '/vendor-portal/report-problem',
      label: 'Report a problem',
      icon: MessageSquareWarning,
      perm: PP.v.exception,
    },
    { to: '/vendor-portal/notifications', label: 'Notifications', icon: Bell, perm: PP.notifications },
  ].filter((l) => can(l.perm));
  return (
    <PortalPage kind={K} title="Dashboard" perm={PP.v.dashboard} what="the dashboard">
      {q.error ? (
        <PortalError error={q.error} what="the dashboard" />
      ) : !q.data ? (
        <StatusMessage kind="loading" title="Loading your account…" />
      ) : (
        <div className="space-y-6">
          <p className="text-body text-fg-muted">
            Welcome, <span className="font-semibold text-fg">{q.data.vendorName}</span>.
          </p>
          <section aria-label="Account summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Orders to confirm"
              value={n0(q.data.pendingPurchaseOrdersCount)}
              icon={<FileText />}
            />
            <KpiCard
              label="Active jobs"
              value={n0(q.data.activeAssignmentsCount)}
              icon={<Truck />}
              footnote={`${n0(q.data.completedJobsCount)} completed`}
            />
            <KpiCard
              label="Invoices submitted"
              value={n0(q.data.submittedInvoicesCount)}
              icon={<ClipboardCheck />}
            />
            <KpiCard
              label="Due to you"
              value={<Money amount={q.data.outstandingPayableAed} />}
              icon={<Wallet />}
            />
          </section>
          <section aria-label="More" className="grid gap-4 sm:grid-cols-2">
            <KpiCard
              label="Open problem reports"
              value={n0(q.data.openExceptionsCount)}
              icon={<MessageSquareWarning />}
            />
            <KpiCard
              label="Unread notifications"
              value={n0(q.data.unreadNotificationsCount)}
              icon={<Bell />}
            />
          </section>
          {links.length ? (
            <Card>
              <CardHeader title="Go to" />
              <CardBody className="flex flex-wrap gap-2">
                {links.map((l) => (
                  <Link
                    key={l.to}
                    to={l.to}
                    className="flex items-center gap-2 rounded-md border border-border-subtle px-3 py-2 text-body-s font-medium hover:bg-surface-muted"
                  >
                    <l.icon aria-hidden="true" className="size-4 text-fg-muted" />
                    {l.label}
                  </Link>
                ))}
              </CardBody>
            </Card>
          ) : null}
        </div>
      )}
    </PortalPage>
  );
}

// ---------------------------------------------------------------- purchase orders
export function VendorPurchaseOrdersPage() {
  const navigate = useNavigate();
  return (
    <PortalPage
      kind={K}
      title="Purchase orders"
      description="Orders we have placed with you. Open one to confirm it."
      perm={PP.v.poView}
      what="purchase orders"
    >
      <PagedTable<VendorPo>
        path={`${V}/purchase-orders`}
        caption="Purchase orders"
        searchable
        searchLabel="Search purchase orders"
        rowKey={(p) => p.id}
        onRowClick={(p) => navigate({ to: '/vendor-portal/purchase-orders/$id', params: { id: p.id } })}
        emptyTitle="No purchase orders yet"
        columns={[
          {
            key: 'n',
            header: 'Order',
            cell: (p) => (
              <CellLink to="/vendor-portal/purchase-orders/$id" params={{ id: p.id }}>
                {p.poNumber}
              </CellLink>
            ),
          },
          { key: 'd', header: 'Ordered', cell: (p) => formatDate(p.orderDate) },
          {
            key: 'e',
            header: 'Expected',
            hideOnMobile: true,
            cell: (p) => formatDate(p.expectedDeliveryDate),
          },
          {
            key: 'a',
            header: 'Total',
            align: 'right',
            cell: (p) => <Money amount={p.grossAmount} currency={p.currencyCode} />,
          },
          { key: 's', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
        ]}
      />
    </PortalPage>
  );
}

export function VendorPurchaseOrderPage() {
  const { id } = useParams({ strict: false }) as { id: string };
  const can = usePortalCan();
  const q = usePortalGet<VendorPo>(`${V}/purchase-orders/${encodeURIComponent(id)}`);
  const write = usePortalWrite();
  const [spec, setSpec] = useState<ConfirmSpec>();
  const [key] = useState(newIdempotencyKey);
  const po = q.data;
  const ack = (action: 'Accept' | 'Reject' | 'Clarification'): ConfirmSpec => ({
    title:
      action === 'Accept'
        ? `Accept order ${po!.poNumber}?`
        : action === 'Reject'
          ? `Decline order ${po!.poNumber}?`
          : `Ask a question about ${po!.poNumber}`,
    description:
      action === 'Accept'
        ? 'You confirm you will deliver this order at the prices and dates shown.'
        : action === 'Reject'
          ? 'We will be told you cannot take this order. Please give a reason.'
          : 'Tell us what needs to be clarified before you can confirm.',
    confirm: action === 'Accept' ? 'Accept order' : action === 'Reject' ? 'Decline order' : 'Send question',
    danger: action === 'Reject',
    note: action === 'Accept' ? 'optional' : 'required',
    noteLabel: action === 'Accept' ? 'Note (optional)' : action === 'Reject' ? 'Reason' : 'Your question',
    path: `${V}/purchase-orders/${encodeURIComponent(id)}/acknowledge`,
    body: (note) => ({
      action,
      expectedVersionNumber: num(po!.versionNumber),
      notes: note || null,
      idempotencyKey: `${key}-${action}`,
    }),
    done: action === 'Accept' ? 'Order accepted' : action === 'Reject' ? 'Order declined' : 'Question sent',
  });
  return (
    <PortalPage
      kind={K}
      title={po ? `Purchase order ${po.poNumber}` : 'Purchase order'}
      printable={!!po}
      perm={PP.v.poView}
      what="this purchase order"
      crumbs={[
        { label: 'Purchase orders', to: '/vendor-portal/purchase-orders' },
        { label: po?.poNumber ?? 'Order' },
      ]}
      actions={
        po &&
        can(PP.v.poAcknowledge) &&
        !['Accepted', 'Rejected', 'Cancelled', 'Closed'].includes(po.status) ? (
          <>
            <Button variant="ghost" onClick={() => setSpec(ack('Clarification'))}>
              Ask a question
            </Button>
            <Button variant="secondary" onClick={() => setSpec(ack('Reject'))}>
              Decline
            </Button>
            <Button onClick={() => setSpec(ack('Accept'))}>Accept</Button>
          </>
        ) : null
      }
    >
      {q.error ? (
        <PortalError error={q.error} what="this purchase order" />
      ) : !po ? (
        <StatusMessage kind="loading" title="Loading…" />
      ) : (
        <div className="space-y-4">
          <Card>
            <CardBody>
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Status', value: <StatusBadge status={po.status} /> },
                  { label: 'Version', value: String(num(po.versionNumber)) },
                  { label: 'Ordered', value: formatDate(po.orderDate) },
                  { label: 'Expected', value: formatDate(po.expectedDeliveryDate) },
                  { label: 'Before VAT', value: <Money amount={po.netAmount} currency={po.currencyCode} /> },
                  {
                    label: 'Total',
                    value: (
                      <Money amount={po.grossAmount} currency={po.currencyCode} className="font-semibold" />
                    ),
                  },
                ]}
              />
              {po.vendorTerms ? (
                <div className="mt-4">
                  <h2 className="text-caption font-medium uppercase tracking-wide text-fg-muted">Terms</h2>
                  <p className="mt-1 whitespace-pre-wrap text-body-s">{po.vendorTerms}</p>
                </div>
              ) : null}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Lines" />
            <DataTable
              caption="Order lines"
              rows={po.lines}
              rowKey={(l) => l.id}
              emptyTitle="No lines"
              columns={[
                { key: 'n', header: '#', cell: (l) => num(l.lineNumber) },
                { key: 'd', header: 'Description', cell: (l) => l.description },
                {
                  key: 'q',
                  header: 'Quantity',
                  align: 'right',
                  cell: (l) => `${qty(l.quantity)} ${l.uomCode}`,
                },
                {
                  key: 'c',
                  header: 'Unit cost',
                  align: 'right',
                  hideOnMobile: true,
                  cell: (l) => <Money amount={l.unitCost} currency={po.currencyCode} />,
                },
                {
                  key: 't',
                  header: 'Amount',
                  align: 'right',
                  cell: (l) => <Money amount={l.lineNetAmount} currency={po.currencyCode} />,
                },
              ]}
            />
          </Card>
        </div>
      )}
      <ConfirmDialog spec={spec} onClose={() => setSpec(undefined)} write={write} />
    </PortalPage>
  );
}

// ---------------------------------------------------------------- jobs + work status
export function VendorJobsPage() {
  const can = usePortalCan();
  const [job, setJob] = useState<VendorJob>();
  // One row per job and purchase order; PO numbers come from the vendor's own PO list when visible.
  const pos = usePortalGet<Paged<VendorPo>>(
    `${V}/purchase-orders${qs({ page: 1, pageSize: 100 })}`,
    can(PP.v.poView),
  );
  const poNo = (id: string | null) =>
    id ? (pos.data?.items.find((p) => p.id === id)?.poNumber ?? 'Linked order') : '—';
  return (
    <PortalPage
      kind={K}
      title="Jobs"
      description="Work assigned to you. Keep us updated on progress."
      perm={PP.v.job}
      what="jobs"
    >
      <PagedTable<VendorJob>
        path={`${V}/jobs`}
        caption="Jobs"
        rowKey={vendorJobKey}
        emptyTitle="No jobs assigned to you"
        columns={[
          { key: 'n', header: 'Job', cell: (j) => <DocRef>{j.jobNumber}</DocRef> },
          { key: 'po', header: 'Purchase order', cell: (j) => poNo(j.purchaseOrderId) },
          { key: 'd', header: 'Scope', cell: (j) => j.serviceScopeSummary ?? '—' },
          { key: 's', header: 'Scheduled', hideOnMobile: true, cell: (j) => formatDate(j.scheduledDate) },
          { key: 'st', header: 'Status', cell: (j) => <StatusBadge status={j.vendorSafeStatus} /> },
          {
            key: 'a',
            header: <span className="sr-only">Actions</span>,
            align: 'right',
            cell: (j) =>
              can(PP.v.completion) ? (
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={`Update status of ${j.jobNumber}`}
                  onClick={() => setJob(j)}
                >
                  Update status
                </Button>
              ) : null,
          },
        ]}
      />
      <WorkStatusDialog job={job} onClose={() => setJob(undefined)} />
    </PortalPage>
  );
}

function WorkStatusDialog({ job, onClose }: { job?: VendorJob; onClose: () => void }) {
  const write = usePortalWrite();
  const can = usePortalCan();
  const { attach, upload } = useAttachment();
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [done, setDone] = useState('');
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [key, setKey] = useState(newIdempotencyKey);
  const close = () => {
    write.reset();
    upload.reset();
    setStatus('');
    setDone('');
    setDate('');
    setNotes('');
    setFile(null);
    setErrs({});
    setKey(newIdempotencyKey());
    onClose();
  };
  return (
    <FormDialog
      open={!!job}
      title={job ? `Update status of ${job.jobNumber}` : ''}
      description="Your update is reviewed by our operations team."
      onClose={close}
      error={upload.error ?? write.error}
      busy={write.isPending || upload.isPending}
      submit="Send update"
      onSubmit={async () => {
        const e: Record<string, string> = {};
        if (!status) e.status = 'Choose the status';
        if (done && !(Number(done) >= 0)) e.done = 'Enter a number';
        if (file && uploadProblem(file)) e.file = uploadProblem(file)!;
        setErrs(e);
        if (Object.keys(e).length || !job) return;
        try {
          const evidenceDocumentId =
            file && can(PP.documentsUpload)
              ? await attach(file, { type: 'Job', id: job.id }, `Work status ${job.jobNumber}`, 'Evidence')
              : null;
          await write.mutateAsync({
            method: 'post',
            path: `${V}/jobs/${encodeURIComponent(job.id)}/work-status`,
            body: {
              progressStatus: status,
              completedQuantity: done ? Number(done) : null,
              actualDate: orNull(date),
              notes: orNull(notes),
              evidenceDocumentId,
              idempotencyKey: key,
            },
          });
          toast({ title: 'Status update sent' });
          close();
        } catch {
          /* shown in the dialog */
        }
      }}
    >
      <div className={formGrid}>
        <SelectField
          label="Status"
          required
          placeholder="Choose…"
          options={WORK_STATUSES.map((s) => ({ value: s, label: WORK_LABEL[s]! }))}
          value={status}
          error={errs.status}
          onChange={(e) => setStatus(e.target.value)}
        />
        <TextField
          label="Date"
          type="date"
          hint="When it started, finished or was delayed."
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <TextField
          label="Quantity done (optional)"
          inputMode="decimal"
          value={done}
          error={errs.done}
          onChange={(e) => setDone(e.target.value)}
        />
        <TextareaField
          label="Notes (optional)"
          className="sm:col-span-2"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        {can(PP.documentsUpload) ? (
          <div className="sm:col-span-2">
            <FileField
              label="Photo or document (optional)"
              file={file}
              onChange={setFile}
              error={errs.file}
            />
          </div>
        ) : null}
      </div>
    </FormDialog>
  );
}

// ---------------------------------------------------------------- release orders + POD
export function VendorReleaseOrdersPage() {
  const can = usePortalCan();
  const [ro, setRo] = useState<ReleaseOrder>();
  return (
    <PortalPage
      kind={K}
      title="Release orders"
      description="Goods to dispatch from the warehouse. Upload the proof of delivery when delivered."
      perm={PP.v.warehouse}
      what="release orders"
    >
      <PagedTable<ReleaseOrder>
        path={`${V}/warehouse/release-orders`}
        caption="Release orders"
        rowKey={(r) => r.id}
        emptyTitle="No release orders"
        columns={[
          { key: 'n', header: 'Release', cell: (r) => <DocRef>{r.releaseNumber}</DocRef> },
          { key: 'w', header: 'Warehouse', cell: (r) => r.warehouseName },
          { key: 'd', header: 'Dispatch', cell: (r) => formatDate(r.expectedDispatchDate) },
          { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'a',
            header: <span className="sr-only">Actions</span>,
            align: 'right',
            cell: (r) =>
              can(PP.v.pod) ? (
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={`Upload proof of delivery for ${r.releaseNumber}`}
                  onClick={() => setRo(r)}
                >
                  Upload POD
                </Button>
              ) : null,
          },
        ]}
      />
      <PodDialog ro={ro} onClose={() => setRo(undefined)} />
    </PortalPage>
  );
}

function PodDialog({ ro, onClose }: { ro?: ReleaseOrder; onClose: () => void }) {
  const write = usePortalWrite();
  const can = usePortalCan();
  const { attach, upload } = useAttachment();
  const toast = useToast();
  const [qtyDone, setQty] = useState('');
  const [date, setDate] = useState('');
  const [receiver, setReceiver] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [key, setKey] = useState(newIdempotencyKey);
  const close = () => {
    write.reset();
    upload.reset();
    setQty('');
    setDate('');
    setReceiver('');
    setNotes('');
    setFile(null);
    setErrs({});
    setKey(newIdempotencyKey());
    onClose();
  };
  return (
    <FormDialog
      open={!!ro}
      title={ro ? `Proof of delivery for ${ro.releaseNumber}` : ''}
      description="Our warehouse team checks it before the release is closed."
      onClose={close}
      error={upload.error ?? write.error}
      busy={write.isPending || upload.isPending}
      submit="Upload proof of delivery"
      onSubmit={async () => {
        const e: Record<string, string> = {};
        if (!(Number(qtyDone) > 0)) e.qty = 'Enter the quantity delivered';
        if (!date) e.date = 'Enter the delivery date';
        if (file && uploadProblem(file)) e.file = uploadProblem(file)!;
        setErrs(e);
        if (Object.keys(e).length || !ro) return;
        try {
          const attachmentDocumentId =
            file && can(PP.documentsUpload)
              ? await attach(
                  file,
                  { type: 'WarehouseRelease', id: ro.id },
                  `POD ${ro.releaseNumber}`,
                  'Proof of delivery',
                )
              : null;
          await write.mutateAsync({
            method: 'post',
            path: `${V}/warehouse/pod-uploads`,
            body: {
              releaseOrderId: ro.id,
              deliveredQuantity: Number(qtyDone),
              deliveryDate: date,
              receiverName: orNull(receiver),
              attachmentDocumentId,
              notes: orNull(notes),
              idempotencyKey: key,
            },
          });
          toast({ title: 'Proof of delivery uploaded' });
          close();
        } catch {
          /* shown in the dialog */
        }
      }}
    >
      <div className={formGrid}>
        <TextField
          label="Quantity delivered"
          required
          inputMode="decimal"
          value={qtyDone}
          error={errs.qty}
          onChange={(e) => setQty(e.target.value)}
        />
        <TextField
          label="Delivered on"
          required
          type="date"
          value={date}
          error={errs.date}
          onChange={(e) => setDate(e.target.value)}
        />
        <TextField label="Received by" value={receiver} onChange={(e) => setReceiver(e.target.value)} />
        <TextareaField
          label="Notes (optional)"
          className="sm:col-span-2"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        {can(PP.documentsUpload) ? (
          <div className="sm:col-span-2">
            <FileField label="Signed delivery note" file={file} onChange={setFile} error={errs.file} />
          </div>
        ) : null}
      </div>
    </FormDialog>
  );
}

// ---------------------------------------------------------------- GRN upload (C5)
const BLANK_GRN: GrnForm = {
  warehouseId: '',
  jobId: '',
  referenceNumber: '',
  quantity: '',
  uomCode: '',
  notes: '',
};

/**
 * Vendor GRN evidence upload (POST /portal/vendor/warehouse/grn-uploads, portal.vendor.grn.upload). Warehouses
 * come only from the vendor's own authorised list (portal.vendor.warehouse.view); where the warehouse is linked
 * only through a job, the job is chosen from GET /portal/vendor/jobs?warehouseId=… (portal.vendor.job.view).
 * The upload is evidence for review: it never receives stock.
 */
export function VendorGrnPage() {
  const can = usePortalCan();
  const write = usePortalWrite();
  const { attach, upload } = useAttachment();
  const [f, setF] = useState<GrnForm>(BLANK_GRN);
  const [file, setFile] = useState<File | null>(null);
  // Uploaded attachment for the current file, kept so a retry does not upload it again.
  const [attached, setAttached] = useState<{ file: File; id: string }>();
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [key, setKey] = useState(newIdempotencyKey);
  const [sent, setSent] = useState<string>();
  const canWarehouses = can(PP.v.warehouse);
  const canJobs = can(PP.v.job);
  const whs = usePortalGet<VendorAuthorizedWarehouse[]>(
    `${V}/warehouse/authorized-warehouses`,
    canWarehouses,
  );
  const wh = (whs.data ?? []).find((w) => w.id === f.warehouseId);
  const jobs = usePortalGet<Paged<VendorJob>>(
    `${V}/jobs${qs({ warehouseId: f.warehouseId, page: 1, pageSize: 100 })}`,
    canJobs && !!f.warehouseId,
  );
  const busy = write.isPending || upload.isPending;
  const set = (k: keyof GrnForm) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const reset = () => {
    write.reset();
    upload.reset();
    setF(BLANK_GRN);
    setFile(null);
    setAttached(undefined);
    setErrs({});
    setKey(newIdempotencyKey());
    setSent(undefined);
  };
  const refusal =
    write.error && isProblemDetailsError(write.error) && [400, 403].includes(write.error.status)
      ? grnUploadRefusal(write.error.status, write.error.problem.detail)
      : undefined;
  const jobBlocked = !!wh?.requiresJobId && !canJobs;
  return (
    <PortalPage
      kind={K}
      title="Goods received notes"
      description="Send us your goods received note for a warehouse you work with. Our warehouse team checks it before any stock is received."
      perm={PP.v.grn}
      what="goods received notes"
    >
      {sent ? (
        <StatusMessage
          kind="empty"
          title={`GRN ${sent}: submitted for review — stock is not received until the warehouse confirms.`}
          description="You will get a notification when our warehouse team has checked it."
          action={
            <Button variant="secondary" onClick={reset}>
              Send another goods received note
            </Button>
          }
        />
      ) : !canWarehouses ? (
        <StatusMessage
          kind="denied"
          title="Your account cannot list the warehouses you work with"
          description="A goods received note needs the warehouse. Ask your account manager for warehouse access."
        />
      ) : whs.error ? (
        <PortalError error={whs.error} what="your warehouses" />
      ) : whs.data && whs.data.length === 0 ? (
        <StatusMessage
          kind="empty"
          title="No warehouses are linked to your account"
          description="When you operate a warehouse for us, or a job at one is assigned to you, it appears here."
        />
      ) : (
        <Card>
          <CardBody>
            <form
              noValidate
              aria-label="Goods received note"
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                const v = grnFormProblems(f, wh?.requiresJobId);
                if (jobBlocked) v.jobId = 'Your account cannot list jobs';
                if (file && uploadProblem(file)) v.file = uploadProblem(file)!;
                setErrs(v);
                if (Object.keys(v).length) return;
                try {
                  let attachmentDocumentId: string | null = null;
                  if (file && can(PP.documentsUpload)) {
                    if (attached?.file === file) attachmentDocumentId = attached.id;
                    else {
                      attachmentDocumentId = await attach(
                        file,
                        f.jobId ? { type: 'Job', id: f.jobId } : { type: 'Warehouse', id: f.warehouseId },
                        `GRN ${f.referenceNumber.trim()}`,
                        'Goods received note',
                      );
                      if (attachmentDocumentId) setAttached({ file, id: attachmentDocumentId });
                    }
                  }
                  await write.mutateAsync({
                    method: 'post',
                    path: `${V}/warehouse/grn-uploads`,
                    body: grnUploadBody(f, attachmentDocumentId, key),
                  });
                  setSent(f.referenceNumber.trim());
                } catch {
                  /* shown below; the same idempotency key is reused on retry */
                }
              }}
            >
              <div className={formGrid}>
                <PickField
                  label="Warehouse"
                  required
                  name="warehouseId"
                  error={errs.warehouseId}
                  hint={wh ? warehouseRelationText(wh) : undefined}
                  options={(whs.data ?? []).map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` }))}
                  value={f.warehouseId}
                  onChange={(v) => {
                    // A job belongs to one warehouse's list: changing the warehouse clears it.
                    setF((o) => ({ ...o, warehouseId: v, jobId: '' }));
                    setErrs({});
                  }}
                />
                {f.warehouseId && canJobs ? (
                  <PickField
                    label={wh?.requiresJobId ? 'Job' : 'Job (optional)'}
                    required={!!wh?.requiresJobId}
                    name="jobId"
                    error={errs.jobId}
                    hint={
                      jobs.data && jobs.data.items.length === 0
                        ? 'No jobs at this warehouse are assigned to you.'
                        : undefined
                    }
                    placeholder={wh?.requiresJobId ? 'Choose…' : 'No job'}
                    options={[
                      ...[...new Map((jobs.data?.items ?? []).map((j) => [j.id, j])).values()].map((j) => ({
                        value: j.id,
                        label: `${j.jobNumber}${j.serviceScopeSummary ? ` · ${j.serviceScopeSummary}` : ''}`,
                      })),
                    ]}
                    value={f.jobId}
                    onChange={set('jobId')}
                  />
                ) : null}
                <TextField
                  label="Your GRN reference"
                  required
                  name="referenceNumber"
                  value={f.referenceNumber}
                  error={errs.referenceNumber}
                  onChange={(e) => set('referenceNumber')(e.target.value)}
                />
                <TextField
                  label="Quantity received (optional)"
                  inputMode="decimal"
                  name="quantity"
                  value={f.quantity}
                  error={errs.quantity}
                  onChange={(e) => set('quantity')(e.target.value)}
                />
                <TextField
                  label="Unit (optional)"
                  hint="For example CTN or PLT"
                  value={f.uomCode}
                  onChange={(e) => set('uomCode')(e.target.value)}
                />
                <TextareaField
                  label="Notes (optional)"
                  className="sm:col-span-2"
                  value={f.notes}
                  onChange={(e) => set('notes')(e.target.value)}
                />
                {can(PP.documentsUpload) ? (
                  <div className="sm:col-span-2">
                    <FileField
                      label="GRN document (optional)"
                      file={file}
                      onChange={setFile}
                      error={errs.file}
                    />
                  </div>
                ) : null}
              </div>
              {jobBlocked ? (
                <StatusMessage
                  kind="denied"
                  title="Your account cannot list jobs"
                  description="This warehouse is linked to you only through a job, so the job must be chosen. Ask your account manager for job access."
                />
              ) : null}
              {upload.error ? (
                <PortalError error={upload.error} />
              ) : refusal ? (
                <StatusMessage kind="error" title={refusal.title} description={refusal.reason} />
              ) : write.error ? (
                <PortalError error={write.error} />
              ) : null}
              <p className="text-caption text-fg-muted">
                Sending this does not receive stock: our warehouse team confirms the goods first.
              </p>
              <div className="flex justify-end border-t border-border-subtle pt-4">
                <Button type="submit" busy={busy} disabled={jobBlocked}>
                  {write.error || upload.error ? 'Try again' : 'Submit for review'}
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>
      )}
    </PortalPage>
  );
}

// ---------------------------------------------------------------- invoice submission
export function VendorInvoiceSubmitPage() {
  const write = usePortalWrite();
  const can = usePortalCan();
  const { attach, upload } = useAttachment();
  const pos = usePortalGet<Paged<VendorPo>>(
    `${V}/purchase-orders${qs({ page: 1, pageSize: 100 })}`,
    can(PP.v.poView),
  );
  const [poId, setPoId] = useState('');
  const [no, setNo] = useState('');
  const [date, setDate] = useState('');
  const [net, setNet] = useState('');
  const [tax, setTax] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [key, setKey] = useState(newIdempotencyKey);
  const [sent, setSent] = useState<string>();
  const po = pos.data?.items.find((p) => p.id === poId);
  const busy = write.isPending || upload.isPending;
  const reset = () => {
    write.reset();
    upload.reset();
    setPoId('');
    setNo('');
    setDate('');
    setNet('');
    setTax('');
    setNotes('');
    setFile(null);
    setErrs({});
    setKey(newIdempotencyKey());
    setSent(undefined);
  };
  return (
    <PortalPage
      kind={K}
      title="Submit an invoice"
      description="Send us your invoice for a purchase order. Our accounts team checks it against the order."
      perm={PP.v.invoice}
      what="invoice submission"
    >
      {sent ? (
        <StatusMessage
          kind="empty"
          title={`Invoice ${sent} submitted`}
          description="It is now with our accounts team for review. You will get a notification when it is processed."
          action={
            <Button variant="secondary" onClick={reset}>
              Submit another invoice
            </Button>
          }
        />
      ) : (
        <Card>
          <CardBody>
            <form
              noValidate
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                const v: Record<string, string> = {};
                if (!poId) v.po = 'Choose the purchase order';
                if (!no.trim()) v.no = 'Enter your invoice number';
                if (!date) v.date = 'Enter the invoice date';
                if (!(Number(net) > 0)) v.net = 'Enter the amount before VAT';
                if (tax !== '' && !(Number(tax) >= 0)) v.tax = 'Enter the VAT amount';
                if (!file) v.file = 'Attach your invoice';
                else if (uploadProblem(file)) v.file = uploadProblem(file)!;
                setErrs(v);
                if (Object.keys(v).length || !po) return;
                try {
                  const attachmentDocumentId = await attach(
                    file,
                    { type: 'PurchaseOrder', id: po.id },
                    `Invoice ${no.trim()}`,
                    'Vendor invoice',
                  );
                  await write.mutateAsync({
                    method: 'post',
                    path: `${V}/invoice-submissions`,
                    body: {
                      vendorInvoiceNumber: no.trim(),
                      invoiceDate: date,
                      purchaseOrderId: po.id,
                      jobId: null,
                      submittedNetAmount: Number(net),
                      submittedTaxAmount: tax === '' ? 0 : Number(tax),
                      currencyCode: po.currencyCode,
                      attachmentDocumentId,
                      notes: orNull(notes),
                      idempotencyKey: key,
                      isExceptionSubmission: false,
                      exceptionReason: null,
                      lines: null,
                    },
                  });
                  setSent(no.trim());
                } catch {
                  /* shown below */
                }
              }}
            >
              <div className={formGrid}>
                <PickField
                  label="Purchase order"
                  required
                  searchable
                  error={errs.po}
                  options={(pos.data?.items ?? []).map((p) => ({
                    value: p.id,
                    label: `${p.poNumber} · ${formatDate(p.orderDate)}`,
                  }))}
                  value={poId}
                  onChange={setPoId}
                />
                <TextField
                  label="Your invoice number"
                  required
                  value={no}
                  error={errs.no}
                  onChange={(e) => setNo(e.target.value)}
                />
                <TextField
                  label="Invoice date"
                  required
                  type="date"
                  value={date}
                  error={errs.date}
                  onChange={(e) => setDate(e.target.value)}
                />
                <TextField
                  label={`Amount before VAT${po ? ` (${po.currencyCode})` : ''}`}
                  required
                  inputMode="decimal"
                  value={net}
                  error={errs.net}
                  hint={
                    po
                      ? `Order amount before VAT: ${formatNumber(num(po.netAmount), 2)} ${po.currencyCode}`
                      : undefined
                  }
                  onChange={(e) => setNet(e.target.value)}
                />
                <TextField
                  label="VAT amount"
                  inputMode="decimal"
                  value={tax}
                  error={errs.tax}
                  onChange={(e) => setTax(e.target.value)}
                />
                <TextareaField
                  label="Notes (optional)"
                  className="sm:col-span-2"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
                <div className="sm:col-span-2">
                  {can(PP.documentsUpload) ? (
                    <FileField
                      label="Invoice file"
                      required
                      file={file}
                      onChange={setFile}
                      error={errs.file}
                    />
                  ) : (
                    <StatusMessage
                      kind="denied"
                      title="Your account cannot upload files"
                      description="An invoice must be attached. Ask your account manager for upload access."
                    />
                  )}
                </div>
              </div>
              {upload.error ? (
                <PortalError error={upload.error} />
              ) : write.error ? (
                <PortalError error={write.error} />
              ) : null}
              <p className="text-caption text-fg-muted">
                Fields marked <span className="text-brand">*</span> are required.
              </p>
              <div className="flex justify-end border-t border-border-subtle pt-4">
                <Button type="submit" busy={busy} disabled={!can(PP.documentsUpload)}>
                  Submit invoice
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>
      )}
    </PortalPage>
  );
}

// ---------------------------------------------------------------- payments + statement
export function VendorPaymentsPage() {
  return (
    <PortalPage
      kind={K}
      title="Payments"
      description="Payments we have made to you."
      perm={PP.v.payment}
      what="payments"
    >
      <PagedTable<VendorPayment>
        path={`${V}/payments`}
        caption="Payments"
        rowKey={(p) => p.id}
        emptyTitle="No payments yet"
        columns={[
          { key: 'n', header: 'Payment', cell: (p) => <DocRef>{p.paymentNumber}</DocRef> },
          { key: 'd', header: 'Date', cell: (p) => formatDate(p.paymentDate) },
          {
            key: 'a',
            header: 'Amount',
            align: 'right',
            cell: (p) => <Money amount={p.amount} currency={p.currencyCode} />,
          },
          { key: 's', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
        ]}
      />
    </PortalPage>
  );
}

export function VendorStatementPage() {
  return (
    <PortalPage
      kind={K}
      title="Statement"
      printable
      description="Your account with us for a period."
      perm={PP.v.statement}
      what="your statement"
    >
      <StatementView path={`${V}/statements`} kind="vendor" />
    </PortalPage>
  );
}
