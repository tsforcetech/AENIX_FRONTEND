import { Link, useNavigate, useParams } from '@tanstack/react-router';
import {
  Bell,
  Boxes,
  ClipboardList,
  Download,
  FileText,
  MessageSquareWarning,
  PackagePlus,
  PackageMinus,
  Plus,
  Receipt,
  Truck,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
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
import { formatDate, formatNumber } from '@/shared/utils/format';
import { newIdempotencyKey } from '@/features/ops-shared/ops-ui';
import { PickField } from '@/features/master-data/master-ui';
import {
  PORTAL,
  PP,
  qs,
  usePortalCan,
  usePortalDownload,
  usePortalGet,
  usePortalWrite,
  type Contract,
  type CustomerDashboard,
  type CustomerInvoice,
  type CustomerJob,
  type Enquiry,
  type Paged,
  type Project,
  type Quotation,
  type Receipt as ReceiptRow,
  type ServiceOrder,
  type Statement,
  type StockItem,
} from './portal-api';
import { num, uploadProblem } from './portal-logic';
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

const K = 'customer' as const;
const C = `${PORTAL}/customer`;
const n0 = (v: unknown) => formatNumber(num(v), 0);
const qty = (v: unknown) => formatNumber(num(v));

// ---------------------------------------------------------------- dashboard
export function CustomerDashboardPage() {
  const can = usePortalCan();
  const q = usePortalGet<CustomerDashboard>(`${C}/dashboard`, can(PP.c.dashboard));
  const links = [
    { to: '/portal/quotations', label: 'Quotations', icon: FileText, perm: PP.c.quotationView },
    { to: '/portal/jobs', label: 'My jobs', icon: Truck, perm: PP.c.job },
    { to: '/portal/stock', label: 'My stock', icon: Boxes, perm: PP.c.warehouseView },
    { to: '/portal/invoices', label: 'Invoices', icon: Receipt, perm: PP.c.invoice },
    {
      to: '/portal/report-problem',
      label: 'Report a problem',
      icon: MessageSquareWarning,
      perm: PP.c.exception,
    },
    { to: '/portal/notifications', label: 'Notifications', icon: Bell, perm: PP.notifications },
  ].filter((l) => can(l.perm));
  return (
    <PortalPage kind={K} title="Dashboard" perm={PP.c.dashboard} what="the dashboard">
      {q.error ? (
        <PortalError error={q.error} what="the dashboard" />
      ) : !q.data ? (
        <StatusMessage kind="loading" title="Loading your account…" />
      ) : (
        <div className="space-y-6">
          <p className="text-body text-fg-muted">
            Welcome, <span className="font-semibold text-fg">{q.data.customerName}</span>. Here is your
            account at a glance.
          </p>
          <section aria-label="Account summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Outstanding balance"
              value={<Money amount={q.data.outstandingBalanceAed} />}
              icon={<Wallet />}
              footnote={`${n0(q.data.outstandingInvoicesCount)} open invoice(s)`}
            />
            <KpiCard
              label="Quotations to review"
              value={n0(q.data.pendingCustomerActionsCount)}
              icon={<FileText />}
              footnote={`${n0(q.data.activeQuotationsCount)} active`}
            />
            <KpiCard
              label="Jobs in progress"
              value={n0(q.data.jobsInProgressCount)}
              icon={<Truck />}
              footnote={`${n0(q.data.completedJobsCount)} completed`}
            />
            <KpiCard
              label="Stock available"
              value={qty(q.data.totalAvailableStockUnits)}
              icon={<Boxes />}
              footnote={`${qty(q.data.totalPhysicalStockUnits)} units in our warehouses`}
            />
          </section>
          <section aria-label="More" className="grid gap-4 sm:grid-cols-3">
            <KpiCard
              label="Active contracts"
              value={n0(q.data.activeContractsCount)}
              icon={<ClipboardList />}
            />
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

// ---------------------------------------------------------------- enquiries
export function CustomerEnquiriesPage() {
  const can = usePortalCan();
  const [open, setOpen] = useState(false);
  return (
    <PortalPage
      kind={K}
      title="Enquiries"
      description="Ask us for a quotation or a new service."
      perm={PP.c.enquiryView}
      what="enquiries"
      actions={
        can(PP.c.enquiryCreate) ? (
          <Button icon={<Plus />} onClick={() => setOpen(true)}>
            New enquiry
          </Button>
        ) : null
      }
    >
      <PagedTable<Enquiry>
        path={`${C}/enquiries`}
        caption="Enquiries"
        searchable
        searchLabel="Search enquiries"
        rowKey={(e) => e.id}
        emptyTitle="No enquiries yet"
        emptyDescription="Use “New enquiry” to ask us for a service or a price."
        columns={[
          { key: 'n', header: 'Enquiry', cell: (e) => <DocRef>{e.enquiryNumber}</DocRef> },
          { key: 's', header: 'Subject', cell: (e) => e.subject ?? '—' },
          {
            key: 'd',
            header: 'Wanted by',
            hideOnMobile: true,
            cell: (e) => formatDate(e.requestedServiceDate),
          },
          { key: 'c', header: 'Sent', hideOnMobile: true, cell: (e) => formatDate(e.createdAtUtc) },
          { key: 'st', header: 'Status', cell: (e) => <StatusBadge status={e.status} /> },
        ]}
      />
      <NewEnquiryDialog open={open} onClose={() => setOpen(false)} />
    </PortalPage>
  );
}

function NewEnquiryDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const write = usePortalWrite();
  const toast = useToast();
  const empty = {
    subject: '',
    description: '',
    serviceLocation: '',
    requestedServiceDate: '',
    customerReference: '',
    contactPhone: '',
  };
  const [v, setV] = useState(empty);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [key, setKey] = useState(newIdempotencyKey);
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) =>
    setV((p) => ({ ...p, [k]: e.target.value }));
  const close = () => {
    write.reset();
    setV(empty);
    setErrs({});
    setKey(newIdempotencyKey());
    onClose();
  };
  return (
    <FormDialog
      open={open}
      title="New enquiry"
      description="Tell us what you need. We will reply with a quotation."
      onClose={close}
      error={write.error}
      busy={write.isPending}
      submit="Send enquiry"
      onSubmit={() => {
        const e: Record<string, string> = {};
        if (!v.subject.trim()) e.subject = 'Enter a subject';
        if (!v.description.trim()) e.description = 'Describe what you need';
        setErrs(e);
        if (Object.keys(e).length) return;
        write.mutate(
          {
            method: 'post',
            path: `${C}/enquiries`,
            body: {
              subject: v.subject.trim(),
              description: v.description.trim(),
              serviceId: null,
              serviceLocation: orNull(v.serviceLocation),
              requestedServiceDate: orNull(v.requestedServiceDate),
              customerReference: orNull(v.customerReference),
              contactPhone: orNull(v.contactPhone),
              idempotencyKey: key,
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Enquiry sent' });
              close();
            },
          },
        );
      }}
    >
      <div className={formGrid}>
        <TextField
          label="Subject"
          required
          className="sm:col-span-2"
          value={v.subject}
          error={errs.subject}
          onChange={set('subject')}
        />
        <TextareaField
          label="What do you need?"
          required
          rows={4}
          className="sm:col-span-2"
          value={v.description}
          error={errs.description}
          onChange={set('description')}
        />
        <TextField
          label="Where"
          hint="Pick-up, delivery or service location."
          value={v.serviceLocation}
          onChange={set('serviceLocation')}
        />
        <TextField
          label="Wanted by"
          type="date"
          value={v.requestedServiceDate}
          onChange={set('requestedServiceDate')}
        />
        <TextField label="Your reference" value={v.customerReference} onChange={set('customerReference')} />
        <TextField label="Contact phone" type="tel" value={v.contactPhone} onChange={set('contactPhone')} />
      </div>
    </FormDialog>
  );
}

// ---------------------------------------------------------------- quotations
export function CustomerQuotationsPage() {
  const navigate = useNavigate();
  return (
    <PortalPage
      kind={K}
      title="Quotations"
      description="Our offers to you. Open one to accept or reject it."
      perm={PP.c.quotationView}
      what="quotations"
    >
      <PagedTable<Quotation>
        path={`${C}/quotations`}
        caption="Quotations"
        searchable
        searchLabel="Search quotations"
        rowKey={(q) => q.id}
        onRowClick={(q) => navigate({ to: '/portal/quotations/$id', params: { id: q.id } })}
        emptyTitle="No quotations yet"
        emptyDescription="Quotations we send you appear here. Send an enquiry to ask for one."
        columns={[
          {
            key: 'n',
            header: 'Quotation',
            cell: (q) => (
              <CellLink to="/portal/quotations/$id" params={{ id: q.id }}>
                {q.quotationNumber}
              </CellLink>
            ),
          },
          { key: 'v', header: 'Valid until', cell: (q) => formatDate(q.validUntilDate) },
          {
            key: 'a',
            header: 'Total',
            align: 'right',
            cell: (q) => <Money amount={q.grossAmount} currency={q.currencyCode} />,
          },
          { key: 's', header: 'Status', cell: (q) => <StatusBadge status={q.status} /> },
        ]}
      />
    </PortalPage>
  );
}

export function CustomerQuotationPage() {
  const { id } = useParams({ strict: false }) as { id: string };
  const can = usePortalCan();
  const q = usePortalGet<Quotation>(`${C}/quotations/${encodeURIComponent(id)}`);
  const write = usePortalWrite();
  const [spec, setSpec] = useState<ConfirmSpec>();
  const [key] = useState(newIdempotencyKey);
  const quote = q.data;
  const respond = (action: 'Accept' | 'Reject'): ConfirmSpec => ({
    title:
      action === 'Accept'
        ? `Accept quotation ${quote!.quotationNumber}?`
        : `Reject quotation ${quote!.quotationNumber}?`,
    description:
      action === 'Accept'
        ? `You agree to the prices and terms of revision ${num(quote!.currentRevisionNumber)}. We will start arranging the work.`
        : 'We will be told you do not accept this offer. You can add a reason to help us improve it.',
    confirm: action === 'Accept' ? 'Accept quotation' : 'Reject quotation',
    danger: action === 'Reject',
    note: 'optional',
    noteLabel: action === 'Accept' ? 'Note (optional)' : 'Reason (optional)',
    path: `${C}/quotations/${encodeURIComponent(id)}/respond`,
    body: (note) => ({
      action,
      expectedRevisionNumber: num(quote!.currentRevisionNumber),
      notes: note || null,
      idempotencyKey: `${key}-${action}`,
    }),
    done: action === 'Accept' ? 'Quotation accepted' : 'Quotation rejected',
  });
  const open = quote && !['Accepted', 'Rejected', 'Expired', 'Cancelled', 'Converted'].includes(quote.status);
  return (
    <PortalPage
      kind={K}
      title={quote ? `Quotation ${quote.quotationNumber}` : 'Quotation'}
      printable={!!quote}
      perm={PP.c.quotationView}
      what="this quotation"
      crumbs={[
        { label: 'Quotations', to: '/portal/quotations' },
        { label: quote?.quotationNumber ?? 'Quotation' },
      ]}
      actions={
        open && can(PP.c.quotationRespond) ? (
          <>
            <Button variant="secondary" onClick={() => setSpec(respond('Reject'))}>
              Reject
            </Button>
            <Button onClick={() => setSpec(respond('Accept'))}>Accept</Button>
          </>
        ) : null
      }
    >
      {q.error ? (
        <PortalError error={q.error} what="this quotation" />
      ) : !quote ? (
        <StatusMessage kind="loading" title="Loading…" />
      ) : (
        <div className="space-y-4">
          <Card>
            <CardBody>
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Status', value: <StatusBadge status={quote.status} /> },
                  { label: 'Revision', value: String(num(quote.currentRevisionNumber)) },
                  { label: 'Valid until', value: formatDate(quote.validUntilDate) },
                  {
                    label: 'Before VAT',
                    value: <Money amount={quote.netAmount} currency={quote.currencyCode} />,
                  },
                  { label: 'VAT', value: <Money amount={quote.taxAmount} currency={quote.currencyCode} /> },
                  {
                    label: 'Total',
                    value: (
                      <Money
                        amount={quote.grossAmount}
                        currency={quote.currencyCode}
                        className="font-semibold"
                      />
                    ),
                  },
                ]}
              />
              {quote.customerTerms ? (
                <div className="mt-4">
                  <h2 className="text-caption font-medium uppercase tracking-wide text-fg-muted">Terms</h2>
                  <p className="mt-1 whitespace-pre-wrap text-body-s">{quote.customerTerms}</p>
                </div>
              ) : null}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Lines" />
            <DataTable
              caption="Quotation lines"
              rows={quote.lines}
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
                  key: 'p',
                  header: 'Unit price',
                  align: 'right',
                  hideOnMobile: true,
                  cell: (l) => <Money amount={l.unitSellingPrice} currency={quote.currencyCode} />,
                },
                {
                  key: 't',
                  header: 'Total',
                  align: 'right',
                  cell: (l) => <Money amount={l.lineGrossAmount} currency={quote.currencyCode} />,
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

// ---------------------------------------------------------------- simple lists
export function CustomerContractsPage() {
  return (
    <PortalPage
      kind={K}
      title="Contracts"
      description="Your agreements with us."
      perm={PP.c.contract}
      what="contracts"
    >
      <PagedTable<Contract>
        path={`${C}/contracts`}
        caption="Contracts"
        searchable
        searchLabel="Search contracts"
        rowKey={(c) => c.id}
        emptyTitle="No contracts"
        emptyDescription="Signed agreements appear here."
        columns={[
          { key: 'n', header: 'Contract', cell: (c) => <DocRef>{c.contractNumber}</DocRef> },
          { key: 'f', header: 'From', cell: (c) => formatDate(c.effectiveFrom) },
          {
            key: 't',
            header: 'Until',
            cell: (c) => (c.effectiveTo ? formatDate(c.effectiveTo) : 'Open-ended'),
          },
          { key: 'cur', header: 'Currency', hideOnMobile: true, cell: (c) => c.currencyCode },
          { key: 's', header: 'Status', cell: (c) => <StatusBadge status={c.status} /> },
        ]}
      />
    </PortalPage>
  );
}

export function CustomerProjectsPage() {
  return (
    <PortalPage kind={K} title="Projects" perm={PP.c.project} what="projects">
      <PagedTable<Project>
        path={`${C}/projects`}
        caption="Projects"
        rowKey={(p) => p.id}
        emptyTitle="No projects"
        columns={[
          { key: 'c', header: 'Project', cell: (p) => <DocRef>{p.projectCode}</DocRef> },
          { key: 'n', header: 'Name', cell: (p) => p.projectName },
          { key: 's', header: 'Start', hideOnMobile: true, cell: (p) => formatDate(p.startDate) },
          { key: 'e', header: 'Target end', hideOnMobile: true, cell: (p) => formatDate(p.targetEndDate) },
          { key: 'st', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
        ]}
      />
    </PortalPage>
  );
}

export function CustomerServiceOrdersPage() {
  return (
    <PortalPage
      kind={K}
      title="Service orders"
      description="Orders you have placed with us."
      perm={PP.c.serviceOrder}
      what="service orders"
    >
      <PagedTable<ServiceOrder>
        path={`${C}/service-orders`}
        caption="Service orders"
        rowKey={(o) => o.id}
        emptyTitle="No service orders"
        columns={[
          { key: 'n', header: 'Order', cell: (o) => <DocRef>{o.orderNumber}</DocRef> },
          { key: 'd', header: 'Ordered', cell: (o) => formatDate(o.orderDate) },
          {
            key: 'r',
            header: 'Wanted by',
            hideOnMobile: true,
            cell: (o) => formatDate(o.requestedDeliveryDate),
          },
          {
            key: 'a',
            header: 'Total',
            align: 'right',
            cell: (o) => <Money amount={o.totalAmount} currency={o.currencyCode} />,
          },
          { key: 's', header: 'Status', cell: (o) => <StatusBadge status={o.status} /> },
        ]}
      />
    </PortalPage>
  );
}

export function CustomerJobsPage() {
  return (
    <PortalPage
      kind={K}
      title="My jobs"
      description="Every shipment, move and service we are doing for you."
      perm={PP.c.job}
      what="jobs"
    >
      <PagedTable<CustomerJob>
        path={`${C}/jobs`}
        caption="Jobs"
        searchable
        searchLabel="Search jobs"
        rowKey={(j) => j.id}
        emptyTitle="No jobs yet"
        emptyDescription="Jobs appear here once we start work for you."
        columns={[
          { key: 'n', header: 'Job', cell: (j) => <DocRef>{j.jobNumber}</DocRef> },
          { key: 'd', header: 'Service', cell: (j) => j.serviceSummary ?? '—' },
          { key: 's', header: 'Scheduled', hideOnMobile: true, cell: (j) => formatDate(j.scheduledDate) },
          { key: 'c', header: 'Completed', hideOnMobile: true, cell: (j) => formatDate(j.completedDate) },
          { key: 'st', header: 'Status', cell: (j) => <StatusBadge status={j.customerSafeStatus} /> },
        ]}
      />
    </PortalPage>
  );
}

// ---------------------------------------------------------------- warehouse stock
interface LineDraft {
  skuCode: string;
  description: string;
  quantity: string;
  uomCode: string;
  lotNumber: string;
}
const emptyLine = (): LineDraft => ({
  skuCode: '',
  description: '',
  quantity: '',
  uomCode: '',
  lotNumber: '',
});

export function CustomerStockPage() {
  const can = usePortalCan();
  const toast = useToast();
  const dl = usePortalDownload();
  const [warehouseId, setWarehouseId] = useState('');
  const [dialog, setDialog] = useState<'pl' | 'release'>();
  // Warehouses come from the stock the server returns for this customer (no other source exists).
  const all = usePortalGet<Paged<StockItem>>(
    `${C}/warehouse/stock${qs({ page: 1, pageSize: 100 })}`,
    can(PP.c.warehouseView),
  );
  const warehouses = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of all.data?.items ?? []) m.set(s.warehouseId, s.warehouseName);
    return [...m].map(([value, label]) => ({ value, label }));
  }, [all.data]);
  return (
    <PortalPage
      kind={K}
      title="My stock"
      description="What we hold for you, by warehouse. Available = in stock minus reserved and held."
      perm={PP.c.warehouseView}
      what="your stock"
      actions={
        <>
          <Button
            variant="secondary"
            icon={<Download />}
            busy={dl.isPending}
            onClick={() =>
              dl.mutate(
                {
                  path: `${C}/warehouse/stock/export`,
                  query: warehouseId ? { warehouseId } : undefined,
                  fallbackName: 'stock.csv',
                },
                {
                  onSuccess: () => toast({ title: 'Stock list downloaded' }),
                  onError: () => toast({ title: 'The stock list could not be downloaded. Try again later.' }),
                },
              )
            }
          >
            Download CSV
          </Button>
          {can(PP.c.warehouseRequest) ? (
            <>
              <Button variant="secondary" icon={<PackagePlus />} onClick={() => setDialog('pl')}>
                Send product list
              </Button>
              <Button
                icon={<PackageMinus />}
                onClick={() => setDialog('release')}
                disabled={!warehouses.length}
              >
                Request a release
              </Button>
            </>
          ) : null}
        </>
      }
    >
      <PagedTable<StockItem>
        key={warehouseId}
        path={`${C}/warehouse/stock`}
        params={{ warehouseId: warehouseId || undefined }}
        caption="Stock"
        searchable
        searchLabel="Search by item code or description"
        pageSize={50}
        rowKey={(s) => `${s.warehouseId}|${s.skuCode}|${s.lotNumber ?? ''}`}
        emptyTitle="No stock held for you"
        emptyDescription="Send us a product list before your goods arrive, so we can receive them quickly."
        toolbar={
          warehouses.length > 1 ? (
            <SelectField
              label="Warehouse"
              className="w-56"
              placeholder="All warehouses"
              options={warehouses}
              value={warehouseId}
              onChange={(e) => {
                setWarehouseId(e.target.value);
              }}
            />
          ) : null
        }
        columns={[
          {
            key: 'i',
            header: 'Item',
            cell: (s) => (
              <div>
                <div className="font-mono text-[13px] font-medium">{s.skuCode}</div>
                <div className="text-caption text-fg-muted">{s.description}</div>
              </div>
            ),
          },
          { key: 'w', header: 'Warehouse', hideOnMobile: true, cell: (s) => s.warehouseName },
          { key: 'l', header: 'Lot', hideOnMobile: true, cell: (s) => s.lotNumber ?? '—' },
          {
            key: 'p',
            header: 'In stock',
            align: 'right',
            cell: (s) => `${qty(s.physicalQuantity)} ${s.uomCode}`,
          },
          {
            key: 'r',
            header: 'Reserved',
            align: 'right',
            hideOnMobile: true,
            cell: (s) => qty(s.reservedQuantity),
          },
          { key: 'h', header: 'Held', align: 'right', hideOnMobile: true, cell: (s) => qty(s.heldQuantity) },
          {
            key: 'a',
            header: 'Available',
            align: 'right',
            cell: (s) => <span className="font-semibold">{qty(s.availableQuantity)}</span>,
          },
        ]}
      />
      <ProductListDialog
        open={dialog === 'pl'}
        warehouses={warehouses}
        onClose={() => setDialog(undefined)}
      />
      <ReleaseDialog
        open={dialog === 'release'}
        warehouses={warehouses}
        stock={all.data?.items ?? []}
        onClose={() => setDialog(undefined)}
      />
    </PortalPage>
  );
}

function LinesEditor({
  lines,
  onChange,
  withDescription,
  stock,
  errors,
}: {
  lines: LineDraft[];
  onChange: (l: LineDraft[]) => void;
  withDescription?: boolean;
  stock?: StockItem[];
  errors?: Record<number, string>;
}) {
  const set = (i: number, patch: Partial<LineDraft>) =>
    onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <fieldset className="space-y-3 sm:col-span-2">
      <legend className="text-body-s font-semibold">Items</legend>
      {lines.map((l, i) => (
        <div key={i} className="grid gap-3 rounded-lg border border-border-subtle p-3 sm:grid-cols-4">
          {stock ? (
            <PickField
              label={`Item ${i + 1}`}
              required
              searchable
              options={stock.map((s) => ({
                value: `${s.skuCode}|${s.uomCode}`,
                label: `${s.skuCode} · ${s.description} (${qty(s.availableQuantity)} ${s.uomCode} available)`,
              }))}
              value={l.skuCode ? `${l.skuCode}|${l.uomCode}` : ''}
              onChange={(v) => {
                const [skuCode = '', uomCode = ''] = v.split('|');
                set(i, { skuCode, uomCode });
              }}
            />
          ) : (
            <TextField
              label={`Item code ${i + 1}`}
              required
              value={l.skuCode}
              onChange={(e) => set(i, { skuCode: e.target.value })}
            />
          )}
          {withDescription ? (
            <TextField
              label="Description"
              required
              value={l.description}
              onChange={(e) => set(i, { description: e.target.value })}
            />
          ) : null}
          <TextField
            label="Quantity"
            required
            inputMode="decimal"
            value={l.quantity}
            error={errors?.[i]}
            onChange={(e) => set(i, { quantity: e.target.value })}
          />
          {stock ? null : (
            <TextField
              label="Unit"
              required
              hint="For example: PCS, CTN, PLT."
              value={l.uomCode}
              onChange={(e) => set(i, { uomCode: e.target.value })}
            />
          )}
          {withDescription ? (
            <TextField
              label="Lot (optional)"
              value={l.lotNumber}
              onChange={(e) => set(i, { lotNumber: e.target.value })}
            />
          ) : null}
          {lines.length > 1 ? (
            <div className="flex items-end">
              <Button size="sm" variant="ghost" onClick={() => onChange(lines.filter((_, j) => j !== i))}>
                Remove item {i + 1}
              </Button>
            </div>
          ) : null}
        </div>
      ))}
      <Button size="sm" variant="secondary" icon={<Plus />} onClick={() => onChange([...lines, emptyLine()])}>
        Add item
      </Button>
    </fieldset>
  );
}

function lineErrors(
  lines: LineDraft[],
  withDescription: boolean,
  stock?: StockItem[],
): Record<number, string> {
  const e: Record<number, string> = {};
  lines.forEach((l, i) => {
    const q = Number(l.quantity);
    if (!l.skuCode.trim() || !l.uomCode.trim() || (withDescription && !l.description.trim()))
      e[i] = 'Fill in every field of this item';
    else if (!(q > 0)) e[i] = 'Enter a quantity above zero';
    else if (stock) {
      const avail = stock
        .filter((s) => s.skuCode === l.skuCode && s.uomCode === l.uomCode)
        .reduce((t, s) => t + num(s.availableQuantity), 0);
      if (q > avail) e[i] = `Only ${qty(avail)} available`;
    }
  });
  return e;
}

function ProductListDialog({
  open,
  onClose,
  warehouses,
}: {
  open: boolean;
  onClose: () => void;
  warehouses: { value: string; label: string }[];
}) {
  const write = usePortalWrite();
  const toast = useToast();
  const [wh, setWh] = useState('');
  const [ref, setRef] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([emptyLine()]);
  const [errs, setErrs] = useState<{ wh?: string; ref?: string; lines?: Record<number, string> }>({});
  const [key, setKey] = useState(newIdempotencyKey);
  const close = () => {
    write.reset();
    setWh('');
    setRef('');
    setNotes('');
    setLines([emptyLine()]);
    setErrs({});
    setKey(newIdempotencyKey());
    onClose();
  };
  return (
    <FormDialog
      open={open}
      size="xl"
      title="Send product list"
      description="List the goods you are sending to our warehouse so we can receive them."
      onClose={close}
      error={write.error}
      busy={write.isPending}
      submit="Send product list"
      onSubmit={() => {
        const le = lineErrors(lines, true);
        const e = {
          wh: wh ? undefined : 'Choose a warehouse',
          ref: ref.trim() ? undefined : 'Enter your reference',
          lines: le,
        };
        setErrs(e);
        if (e.wh || e.ref || Object.keys(le).length) return;
        write.mutate(
          {
            method: 'post',
            path: `${C}/warehouse/product-lists`,
            body: {
              warehouseId: wh,
              referenceNumber: ref.trim(),
              lines: lines.map((l) => ({
                skuCode: l.skuCode.trim(),
                description: l.description.trim(),
                quantity: Number(l.quantity),
                uomCode: l.uomCode.trim(),
                lotNumber: orNull(l.lotNumber),
              })),
              notes: orNull(notes),
              idempotencyKey: key,
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Product list sent for review' });
              close();
            },
          },
        );
      }}
    >
      {warehouses.length ? null : (
        <StatusMessage
          kind="empty"
          title="No warehouse to choose yet"
          description="We can list warehouses here once we hold stock for you. Send us a message and we will set it up."
        />
      )}
      <div className={formGrid}>
        <SelectField
          label="Warehouse"
          required
          placeholder="Choose…"
          options={warehouses}
          value={wh}
          error={errs.wh}
          onChange={(e) => setWh(e.target.value)}
        />
        <TextField
          label="Your reference"
          required
          hint="Your shipment or order number."
          value={ref}
          error={errs.ref}
          onChange={(e) => setRef(e.target.value)}
        />
        <LinesEditor lines={lines} onChange={setLines} withDescription errors={errs.lines} />
        <TextareaField
          label="Notes (optional)"
          className="sm:col-span-2"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
    </FormDialog>
  );
}

function ReleaseDialog({
  open,
  onClose,
  warehouses,
  stock,
}: {
  open: boolean;
  onClose: () => void;
  warehouses: { value: string; label: string }[];
  stock: StockItem[];
}) {
  const write = usePortalWrite();
  const toast = useToast();
  const [wh, setWh] = useState('');
  const [consignee, setConsignee] = useState('');
  const [address, setAddress] = useState('');
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([emptyLine()]);
  const [errs, setErrs] = useState<{ wh?: string; consignee?: string; lines?: Record<number, string> }>({});
  const [key, setKey] = useState(newIdempotencyKey);
  const whStock = stock.filter((s) => s.warehouseId === wh && num(s.availableQuantity) > 0);
  const close = () => {
    write.reset();
    setWh('');
    setConsignee('');
    setAddress('');
    setDate('');
    setNotes('');
    setLines([emptyLine()]);
    setErrs({});
    setKey(newIdempotencyKey());
    onClose();
  };
  return (
    <FormDialog
      open={open}
      size="xl"
      title="Request a release"
      description="Ask us to dispatch goods from your stock. You cannot request more than is available."
      onClose={close}
      error={write.error}
      busy={write.isPending}
      submit="Send request"
      onSubmit={() => {
        const le = wh ? lineErrors(lines, false, whStock) : {};
        const e = {
          wh: wh ? undefined : 'Choose a warehouse',
          consignee: consignee.trim() ? undefined : 'Enter who receives the goods',
          lines: le,
        };
        setErrs(e);
        if (e.wh || e.consignee || Object.keys(le).length) return;
        write.mutate(
          {
            method: 'post',
            path: `${C}/warehouse/release-requests`,
            body: {
              warehouseId: wh,
              consigneeName: consignee.trim(),
              deliveryAddress: orNull(address),
              requestedDispatchDate: orNull(date),
              lines: lines.map((l) => ({
                skuCode: l.skuCode,
                requestedQuantity: Number(l.quantity),
                uomCode: l.uomCode,
              })),
              notes: orNull(notes),
              idempotencyKey: key,
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Release request sent for review' });
              close();
            },
          },
        );
      }}
    >
      <div className={formGrid}>
        <SelectField
          label="Warehouse"
          required
          placeholder="Choose…"
          options={warehouses}
          value={wh}
          error={errs.wh}
          onChange={(e) => {
            setWh(e.target.value);
            setLines([emptyLine()]);
          }}
        />
        <TextField
          label="Receiver"
          required
          value={consignee}
          error={errs.consignee}
          onChange={(e) => setConsignee(e.target.value)}
        />
        <TextField label="Delivery address" value={address} onChange={(e) => setAddress(e.target.value)} />
        <TextField label="Dispatch on" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        {wh ? <LinesEditor lines={lines} onChange={setLines} stock={whStock} errors={errs.lines} /> : null}
        <TextareaField
          label="Notes (optional)"
          className="sm:col-span-2"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
    </FormDialog>
  );
}

// ---------------------------------------------------------------- invoices + payment evidence
export function CustomerInvoicesPage() {
  const can = usePortalCan();
  const [payFor, setPayFor] = useState<CustomerInvoice | null>();
  return (
    <PortalPage
      kind={K}
      title="Invoices"
      description="Your invoices and what is still to pay."
      perm={PP.c.invoice}
      what="invoices"
      actions={
        can(PP.c.statement) ? (
          <Button variant="secondary" icon={<Wallet />} onClick={() => setPayFor(null)}>
            Send payment proof
          </Button>
        ) : null
      }
    >
      <PagedTable<CustomerInvoice>
        path={`${C}/invoices`}
        caption="Invoices"
        rowKey={(i) => i.id}
        emptyTitle="No invoices yet"
        columns={[
          { key: 'n', header: 'Invoice', cell: (i) => <DocRef>{i.invoiceNumber}</DocRef> },
          { key: 'd', header: 'Date', cell: (i) => formatDate(i.invoiceDate) },
          { key: 'due', header: 'Due', hideOnMobile: true, cell: (i) => formatDate(i.dueDate) },
          {
            key: 't',
            header: 'Total',
            align: 'right',
            cell: (i) => <Money amount={i.grossAmount} currency={i.currencyCode} />,
          },
          {
            key: 'o',
            header: 'To pay',
            align: 'right',
            cell: (i) => (
              <Money
                amount={i.remainingAmount}
                currency={i.currencyCode}
                muted={num(i.remainingAmount) === 0}
              />
            ),
          },
          { key: 's', header: 'Status', cell: (i) => <StatusBadge status={i.financialState} /> },
          {
            key: 'a',
            header: <span className="sr-only">Actions</span>,
            align: 'right',
            cell: (i) =>
              can(PP.c.statement) && num(i.remainingAmount) > 0 ? (
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={`Send payment proof for ${i.invoiceNumber}`}
                  onClick={() => setPayFor(i)}
                >
                  I have paid
                </Button>
              ) : null,
          },
        ]}
      />
      <PaymentEvidenceDialog
        open={payFor !== undefined}
        invoice={payFor ?? null}
        onClose={() => setPayFor(undefined)}
      />
    </PortalPage>
  );
}

function PaymentEvidenceDialog({
  open,
  invoice,
  onClose,
}: {
  open: boolean;
  invoice: CustomerInvoice | null;
  onClose: () => void;
}) {
  const write = usePortalWrite();
  const can = usePortalCan();
  const { attach, upload } = useAttachment();
  const toast = useToast();
  const invoices = usePortalGet<Paged<CustomerInvoice>>(
    `${C}/invoices${qs({ page: 1, pageSize: 100 })}`,
    open && !invoice,
  );
  const [invoiceId, setInvoiceId] = useState('');
  const [ref, setRef] = useState('');
  const [date, setDate] = useState('');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [key, setKey] = useState(newIdempotencyKey);
  const chosen = invoice ?? invoices.data?.items.find((i) => i.id === invoiceId);
  const currency = chosen?.currencyCode ?? 'AED';
  const close = () => {
    write.reset();
    upload.reset();
    setInvoiceId('');
    setRef('');
    setDate('');
    setAmount('');
    setNotes('');
    setFile(null);
    setErrs({});
    setKey(newIdempotencyKey());
    onClose();
  };
  return (
    <FormDialog
      open={open}
      title={invoice ? `Payment proof for ${invoice.invoiceNumber}` : 'Send payment proof'}
      description="Tell us about a payment you made. Our accounts team checks it before it is applied."
      onClose={close}
      error={upload.error ?? write.error}
      busy={write.isPending || upload.isPending}
      submit="Send payment proof"
      onSubmit={async () => {
        const e: Record<string, string> = {};
        if (!ref.trim()) e.ref = 'Enter the payment reference';
        if (!date) e.date = 'Enter the payment date';
        if (!(Number(amount) > 0)) e.amount = 'Enter the amount paid';
        if (file && uploadProblem(file)) e.file = uploadProblem(file)!;
        setErrs(e);
        if (Object.keys(e).length) return;
        try {
          const id = chosen?.id ?? null;
          const attachmentDocumentId =
            file && id && can(PP.documentsUpload)
              ? await attach(
                  file,
                  { type: 'SalesInvoice', id },
                  `Payment proof ${ref.trim()}`,
                  'Payment evidence',
                )
              : null;
          await write.mutateAsync({
            method: 'post',
            path: `${C}/payment-evidence`,
            body: {
              invoiceId: id,
              paymentReference: ref.trim(),
              paymentDate: date,
              amount: Number(amount),
              currencyCode: currency,
              attachmentDocumentId,
              notes: orNull(notes),
              idempotencyKey: key,
            },
          });
          toast({ title: 'Payment proof sent' });
          close();
        } catch {
          /* shown in the dialog */
        }
      }}
    >
      <div className={formGrid}>
        {invoice ? null : (
          <PickField
            label="Invoice (optional)"
            searchable
            hint="Leave empty for a payment on account."
            options={(invoices.data?.items ?? [])
              .filter((i) => num(i.remainingAmount) > 0)
              .map((i) => ({ value: i.id, label: `${i.invoiceNumber} · ${formatDate(i.invoiceDate)}` }))}
            value={invoiceId}
            onChange={setInvoiceId}
          />
        )}
        <TextField
          label="Payment reference"
          required
          hint="Bank transfer or cheque number."
          value={ref}
          error={errs.ref}
          onChange={(e) => setRef(e.target.value)}
        />
        <TextField
          label="Paid on"
          type="date"
          required
          value={date}
          error={errs.date}
          onChange={(e) => setDate(e.target.value)}
        />
        <TextField
          label={`Amount (${currency})`}
          required
          inputMode="decimal"
          value={amount}
          error={errs.amount}
          hint={
            chosen ? `Still to pay: ${formatNumber(num(chosen.remainingAmount), 2)} ${currency}` : undefined
          }
          onChange={(e) => setAmount(e.target.value)}
        />
        {chosen && can(PP.documentsUpload) ? (
          <div className="sm:col-span-2">
            <FileField
              label="Bank slip or receipt (optional)"
              file={file}
              onChange={setFile}
              error={errs.file}
            />
          </div>
        ) : null}
        <TextareaField
          label="Notes (optional)"
          className="sm:col-span-2"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
    </FormDialog>
  );
}

// ---------------------------------------------------------------- statement + receipts
function firstOfMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function StatementView({ path, kind }: { path: string; kind: 'customer' | 'vendor' }) {
  const [from, setFrom] = useState(firstOfMonth);
  const [to, setTo] = useState(today);
  const [applied, setApplied] = useState({ from: firstOfMonth(), to: today() });
  const q = usePortalGet<Statement>(`${path}${qs({ fromDate: applied.from, toDate: applied.to })}`);
  const invalid = !!from && !!to && to < from;
  return (
    <Card>
      <form
        className="flex flex-wrap items-end gap-3 border-b border-border-subtle p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!invalid) setApplied({ from, to });
        }}
      >
        <TextField label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextField
          label="To"
          type="date"
          value={to}
          error={invalid ? 'Must be on or after “From”' : undefined}
          onChange={(e) => setTo(e.target.value)}
        />
        <Button type="submit" variant="secondary">
          Show statement
        </Button>
      </form>
      {q.error ? (
        <div className="p-5">
          <PortalError error={q.error} what="your statement" />
        </div>
      ) : !q.data ? (
        <div className="p-5">
          <StatusMessage kind="loading" title="Loading…" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <div>
              <p className="text-caption uppercase tracking-wide text-fg-muted">
                Opening balance {formatDate(q.data.fromDate)}
              </p>
              <p className="text-title-s font-semibold">
                <Money amount={q.data.openingBalance} currency={q.data.currencyCode} />
              </p>
            </div>
            <div>
              <p className="text-caption uppercase tracking-wide text-fg-muted">
                Closing balance {formatDate(q.data.toDate)}
              </p>
              <p className="text-title-s font-semibold">
                <Money amount={q.data.closingBalance} currency={q.data.currencyCode} />
              </p>
            </div>
          </div>
          <DataTable
            caption="Statement lines"
            rows={q.data.lines}
            rowKey={(l) => `${l.accountingDate}|${l.documentNumber}|${String(l.runningBalance)}`}
            emptyTitle="No movements in this period"
            columns={[
              { key: 'd', header: 'Date', cell: (l) => formatDate(l.accountingDate) },
              { key: 'n', header: 'Document', cell: (l) => <DocRef>{l.documentNumber}</DocRef> },
              {
                key: 't',
                header: 'Type',
                hideOnMobile: true,
                cell: (l) => l.documentType.replace(/([a-z])([A-Z])/g, '$1 $2'),
              },
              {
                key: 'dr',
                header: kind === 'customer' ? 'Charged' : 'Paid to you',
                align: 'right',
                cell: (l) =>
                  num(l.debitAmount) ? <Money amount={l.debitAmount} currency={l.currencyCode} /> : '—',
              },
              {
                key: 'cr',
                header: kind === 'customer' ? 'Paid' : 'Billed',
                align: 'right',
                cell: (l) =>
                  num(l.creditAmount) ? <Money amount={l.creditAmount} currency={l.currencyCode} /> : '—',
              },
              {
                key: 'b',
                header: 'Balance',
                align: 'right',
                cell: (l) => <Money amount={l.runningBalance} currency={l.currencyCode} />,
              },
            ]}
          />
        </>
      )}
    </Card>
  );
}

export function CustomerStatementPage() {
  return (
    <PortalPage
      kind={K}
      title="Statement and receipts"
      printable
      description="Your account movements and the payments we received."
      perm={PP.c.statement}
      what="your statement"
    >
      <div className="space-y-6">
        <StatementView path={`${C}/statements`} kind="customer" />
        <section aria-labelledby="receipts-h" className="space-y-3">
          <h2 id="receipts-h" className="text-title-s font-semibold">
            Receipts
          </h2>
          <PagedTable<ReceiptRow>
            path={`${C}/receipts`}
            caption="Receipts"
            rowKey={(r) => r.id}
            emptyTitle="No receipts yet"
            columns={[
              { key: 'n', header: 'Receipt', cell: (r) => <DocRef>{r.receiptNumber}</DocRef> },
              { key: 'd', header: 'Date', cell: (r) => formatDate(r.receiptDate) },
              {
                key: 'a',
                header: 'Amount',
                align: 'right',
                cell: (r) => <Money amount={r.amount} currency={r.currencyCode} />,
              },
              { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
            ]}
          />
        </section>
      </div>
    </PortalPage>
  );
}
