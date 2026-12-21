import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card as Box, CardBody, CardHeader } from '@/shared/ui/Card';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { ListPage, numberLinkClass } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { RowActions, actionsColumn } from '@/shared/ui/RowActions';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { ActionDialog, d, dt, type ActionSpec, type Row } from '@/features/ops-shared/ops-ui';
import { QueryActionDialog, type QueryAction } from '@/features/ops-warehouse/WhCommon';
import {
  CARD_STATUSES,
  DIMENSIONS,
  KINDS,
  isKind,
  pricingKey,
  period,
  pricingTone,
  rate,
  usePricingGet,
  usePricingWrite,
  withQuery,
  words,
  type Card,
  type CardPage,
  type KindDef,
} from './pricing-api';

const PAGE = 25;
const CUSTOMER = { resource: 'customers', value: 'id' };
const VENDOR = { resource: 'vendors', value: 'id' };
const SERVICE = { resource: 'services', value: 'id' };
const CURRENCY = { resource: 'currencies', value: 'isoCode' };
const UOM = { resource: 'uoms', value: 'code' };

const Status = ({ s }: { s: unknown }) => (s ? <Badge tone={pricingTone(s)}>{words(s)}</Badge> : null);

export const PricingNote = () => (
  <p role="note" className="text-body-s text-fg-muted">
    Rates feed quotations, jobs and billing. Changing a rate affects future charges only; nothing is posted to
    the ledger here.
  </p>
);

/** BE-186: a selling rate may be for one customer project and/or one site (warehouse); blank = general. */
const SCOPE = {
  customerProjectId: { resource: 'customer-projects', value: 'id' },
  warehouseId: { resource: 'warehouses', value: 'id' },
};

/** "Project P-1 · Site DXB-1" for a scoped rate card or line; '' for a general one (BE-186). */
export const scopeText = (r: Row) =>
  [
    r.customerProjectId
      ? `Project ${String(r.customerProjectCode ?? r.customerProjectName ?? '')}`.trim()
      : '',
    r.warehouseId ? `Site ${String(r.warehouseCode ?? r.warehouseName ?? '')}`.trim() : '',
  ]
    .filter(Boolean)
    .join(' · ');

function useKind(): KindDef | undefined {
  const { kind } = useParams({ strict: false });
  return isKind(kind) ? KINDS[kind] : undefined;
}

/** PUT {card}/{id} — header edit (the same editor on the list row and the detail page). */
export function editCardSpec(def: KindDef, c: Card): ActionSpec {
  return {
    title: `Edit ${def.one.toLowerCase()}`,
    description: 'Saving creates a new version; the previous one stays in the history.',
    schema: def.update,
    method: 'put',
    initial: { ...c },
    choices: { status: CARD_STATUSES },
    lookups: { currency: CURRENCY, ...SCOPE },
    extra: { concurrencyStamp: c.concurrencyStamp },
    path: `${def.path}/${encodeURIComponent(c.id)}`,
    submitLabel: 'Save',
    done: 'Saved',
  };
}

/** POST {card}/{id}/deactivate?concurrencyStamp — confirmed; offered while the card is not Inactive. */
export function deactivateCardSpec(def: KindDef, c: Card): QueryAction {
  return {
    title: `Deactivate ${def.one.toLowerCase()}`,
    description: 'Its rates stop being offered by rate lookup. You can set it Active again with Edit.',
    path: `${def.path}/${encodeURIComponent(c.id)}/deactivate`,
    query: { concurrencyStamp: c.concurrencyStamp },
    danger: true,
    confirmLabel: 'Deactivate',
    done: def.deactivated,
  };
}

/** GET {cards}?customerId|vendorId&status&page — M031 / M032 lists. */
export function RateCardsPage() {
  const def = useKind();
  const { principal } = useSession();
  const navigate = useNavigate();
  const write = usePricingWrite();
  const [party, setParty] = useState('');
  const [status, setStatus] = useState('Active');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<ActionSpec>();
  const [qa, setQa] = useState<QueryAction>();
  const q = usePricingGet<CardPage>(
    withQuery(def?.path ?? '', {
      ...(def?.party === 'customer'
        ? { customerId: party }
        : def?.party === 'vendor'
          ? { vendorId: party }
          : {}),
      status,
      page: String(page),
      pageSize: String(PAGE),
    }),
    !!def && hasPermission(principal, def.view),
  );
  if (!def) return <StatusMessage kind="empty" title="Not found" />;
  if (!hasPermission(principal, def.view))
    return (
      <div>
        <PageHeader title={def.title} />
        <StatusMessage
          kind="denied"
          title={`You do not have permission to view ${def.title.toLowerCase()}`}
        />
      </div>
    );
  const canManage = hasPermission(principal, def.manage);
  const partyCol = def.party === 'customer' ? 'Customer' : def.party === 'vendor' ? 'Vendor' : null;
  const plural = def.title.toLowerCase();
  return (
    <>
      <ListPage
        title={def.title}
        description={
          <>
            {def.party === 'customer'
              ? 'Negotiated selling rates per customer.'
              : def.party === 'vendor'
                ? 'Agreed buying rates per vendor (used on purchase orders).'
                : 'Standard selling rates, optionally assigned to customers.'}{' '}
            Rates feed quotations, jobs and billing; a change affects future charges only.{' '}
            <Link to="/pricing/lookup" className="text-link hover:underline">
              Rate lookup
            </Link>
          </>
        }
        views={[
          { value: 'Active', label: `Active ${plural}` },
          ...CARD_STATUSES.filter((x) => x !== 'Active').map((x) => ({ value: x, label: `${x} ${plural}` })),
          { value: '', label: `All ${plural}` },
        ]}
        view={status}
        onView={(v) => {
          setPage(1);
          setStatus(v);
        }}
        newLabel={`New ${def.one.toLowerCase()}`}
        onNew={
          canManage
            ? () =>
                setAction({
                  title: `New ${def.one.toLowerCase()}`,
                  description: 'Rates are added on the next screen. A new card starts Active at version 1.',
                  schema: def.create,
                  exclude: ['lines'],
                  required:
                    def.party === 'customer' ? ['customerId'] : def.party === 'vendor' ? ['vendorId'] : [],
                  lookups: { customerId: CUSTOMER, vendorId: VENDOR, currency: CURRENCY, ...SCOPE },
                  extra: { lines: null },
                  path: def.path,
                  submitLabel: 'Create',
                  done: `${def.one} created`,
                  onDone: (r) => {
                    if (r?.id)
                      void navigate({
                        to: '/pricing/$kind/$id',
                        params: { kind: def.kind, id: String(r.id) },
                      });
                  },
                })
            : undefined
        }
        filterCount={party ? 1 : 0}
        onClearFilters={() => {
          setPage(1);
          setParty('');
        }}
        filters={
          def.party ? (
            <LookupPick
              label={partyCol!}
              spec={def.party === 'customer' ? CUSTOMER : VENDOR}
              value={party}
              onChange={(v) => {
                setPage(1);
                setParty(v);
              }}
              allLabel={`All ${def.party}s`}
            />
          ) : undefined
        }
      >
        {q.error ? <ErrorNote error={q.error} /> : null}
        <DataTable
          caption={def.title}
          rows={q.data?.items ?? []}
          loading={q.isPending}
          rowKey={(c) => c.id}
          onRowClick={(c) =>
            void navigate({ to: '/pricing/$kind/$id', params: { kind: def.kind, id: c.id } })
          }
          emptyTitle={
            party || (status && status !== 'Active')
              ? `No ${def.title.toLowerCase()} match these filters`
              : `No ${def.title.toLowerCase()} yet`
          }
          emptyDescription={`Create a ${def.one.toLowerCase()}, then add its rates on the next screen.`}
          columns={[
            {
              key: 'c',
              header: 'Code',
              cell: (c) => (
                <div>
                  <Link
                    to="/pricing/$kind/$id"
                    params={{ kind: def.kind, id: c.id }}
                    className={numberLinkClass}
                  >
                    {c.code}
                  </Link>
                  <span className="block text-caption text-fg-muted">{c.name}</span>
                  {scopeText(c) ? (
                    <span className="block text-caption text-fg-muted">{scopeText(c)}</span>
                  ) : null}
                </div>
              ),
            },
            ...(partyCol
              ? [
                  {
                    key: 'p',
                    header: partyCol,
                    cell: (c: Card) => d(c.customerName ?? c.vendorName),
                  },
                ]
              : []),
            { key: 'cur', header: 'Currency', cell: (c) => c.currency },
            {
              key: 'e',
              header: 'Effective',
              hideOnMobile: true,
              cell: (c) => period(c.effectiveFrom, c.effectiveTo),
            },
            { key: 'l', header: 'Rates', align: 'right', cell: (c) => String(c.lines?.length ?? 0) },
            { key: 'v', header: 'Version', hideOnMobile: true, cell: (c) => `v${c.version}` },
            { key: 's', header: 'Status', cell: (c) => <Status s={c.status} /> },
            actionsColumn<Card>(
              (c) => c.code,
              (c) => [
                { kind: 'open', to: '/pricing/$kind/$id', params: { kind: def.kind, id: c.id } },
                canManage && { kind: 'edit', onClick: () => setAction(editCardSpec(def, c)) },
                canManage &&
                  c.status !== 'Inactive' && {
                    kind: 'deactivate',
                    onClick: () => setQa(deactivateCardSpec(def, c)),
                  },
              ],
            ),
          ]}
          footer={
            q.data ? (
              <Pagination page={page} pageSize={PAGE} total={q.data.totalCount} onPageChange={setPage} />
            ) : null
          }
        />
      </ListPage>
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
      <QueryActionDialog action={qa} onClose={() => setQa(undefined)} write={write} />
    </>
  );
}

/** GET {card}/{id}; PUT; POST lines (?concurrencyStamp); POST deactivate; history; price-list customers. */
export function RateCardPage() {
  const def = useKind();
  const { id } = useParams({ strict: false });
  const cardId = String(id ?? '');
  const { principal } = useSession();
  const write = usePricingWrite();
  const toast = useToast();
  const customers = useNames(CUSTOMER);
  const [action, setAction] = useState<ActionSpec>();
  const [qa, setQa] = useState<QueryAction>();
  const q = useQuery<Card>({
    queryKey: [...pricingKey, `${def?.path}/${cardId}`],
    enabled: !!def && !!cardId,
    retry: false,
    queryFn: ({ signal }) => api.get<Card>(`${def!.path}/${encodeURIComponent(cardId)}`, { signal }),
  });
  const history = usePricingGet<Row[]>(
    `/api/v1/pricing/rate-cards/${encodeURIComponent(cardId)}/history`,
    !!cardId && hasPermission(principal, 'pricing.history.view'),
  );
  if (!def) return <StatusMessage kind="empty" title="Not found" />;
  const crumbs = [{ label: def.title, to: `/pricing/${def.kind}` }];
  if (q.error)
    return (
      <div>
        <PageHeader title={def.one} crumbs={[...crumbs, { label: def.one }]} />
        <ErrorNote error={q.error} />
      </div>
    );
  const c = q.data;
  if (!c) return <StatusMessage kind="loading" title={`Loading ${def.one.toLowerCase()}…`} />;
  const canManage = hasPermission(principal, def.manage);
  const closed = c.status === 'Inactive' || c.status === 'Superseded';
  const self = `${def.path}/${encodeURIComponent(c.id)}`;
  return (
    <div className="space-y-5">
      <PageHeader
        title={`${c.code} · ${c.name}`}
        description={c.customerName ?? c.vendorName ?? def.one}
        crumbs={[...crumbs, { label: c.code }]}
        meta={
          <div className="flex flex-wrap gap-2">
            <Status s={c.status} />
            <Badge tone="neutral">v{c.version}</Badge>
          </div>
        }
        actions={
          canManage ? (
            <div className="flex flex-wrap gap-2">
              {!closed ? (
                <Button
                  onClick={() =>
                    setAction({
                      title: 'Add a rate',
                      description:
                        'Leave route and equipment fields blank for a general rate. A rate added to an Active card creates a new version.',
                      schema: def.line,
                      lookups: { serviceId: SERVICE, unitOfMeasure: UOM, ...SCOPE },
                      path: withQuery(`${self}/lines`, { concurrencyStamp: c.concurrencyStamp }),
                      submitLabel: 'Add rate',
                      done: 'Rate added',
                    })
                  }
                >
                  Add rate
                </Button>
              ) : null}
              <Button variant="secondary" onClick={() => setAction(editCardSpec(def, c))}>
                Edit
              </Button>
              {def.kind === 'price-lists' ? (
                <Button
                  variant="secondary"
                  onClick={() =>
                    setAction({
                      title: 'Assign to a customer',
                      description: 'The customer gets these standard rates in the dates given.',
                      schema: 'AssignCustomerToPriceListRequest',
                      lookups: { customerId: CUSTOMER },
                      path: `${self}/customers`,
                      submitLabel: 'Assign',
                      done: 'Customer assigned',
                    })
                  }
                >
                  Assign customer
                </Button>
              ) : null}
              {c.status !== 'Inactive' ? (
                <Button variant="secondary" onClick={() => setQa(deactivateCardSpec(def, c))}>
                  Deactivate
                </Button>
              ) : null}
            </div>
          ) : null
        }
      />
      <PricingNote />
      <Box>
        <CardBody>
          <DescriptionList
            columns={3}
            items={[
              { label: 'Currency', value: c.currency },
              { label: 'Effective', value: period(c.effectiveFrom, c.effectiveTo) },
              { label: 'Description', value: d(c.description) },
              { label: 'Last changed', value: dt(c.updatedAtUtc) },
            ]}
          />
        </CardBody>
      </Box>
      <Box>
        <CardHeader
          title="Rates"
          description="Leave route and equipment blank on a rate to make it apply anywhere."
        />
        <DataTable
          caption="Rates"
          rows={c.lines ?? []}
          rowKey={(l) => String(l.id)}
          emptyTitle="No rates yet"
          columns={[
            {
              key: 's',
              header: 'Service',
              cell: (l) => (
                <div>
                  <span className="font-medium">{d(l.serviceCode)}</span>
                  <span className="block text-caption text-fg-muted">{d(l.serviceName)}</span>
                </div>
              ),
            },
            {
              key: 'r',
              header: 'Rate',
              align: 'right',
              cell: (l) => `${rate(l.unitRate, c.currency)} / ${d(l.unitOfMeasure)}`,
            },
            {
              key: 'dim',
              header: 'Applies to',
              hideOnMobile: true,
              cell: (l) =>
                [
                  scopeText(l),
                  ...DIMENSIONS.filter((k) => l[k]).map((k) => `${words(k).toLowerCase()}: ${String(l[k])}`),
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Any',
            },
            {
              key: 'v',
              header: 'Version',
              hideOnMobile: true,
              cell: (l) => `v${d(l.rateCardVersion ?? l.priceListVersion)}`,
            },
            { key: 'st', header: 'Status', cell: (l) => <Status s={l.status} /> },
          ]}
        />
      </Box>
      {def.kind === 'price-lists' ? (
        <Box>
          <CardHeader title="Assigned customers" />
          <DataTable
            caption="Assigned customers"
            rows={(c.assignedCustomerIds ?? []).map((cid) => ({ id: cid }))}
            rowKey={(r) => String(r.id)}
            emptyTitle="Not assigned — offered as the standard list"
            columns={[
              { key: 'c', header: 'Customer', cell: (r) => customers[String(r.id)] ?? String(r.id) },
              {
                key: 'x',
                header: <span className="sr-only">Actions</span>,
                align: 'right',
                cell: (r) =>
                  canManage ? (
                    <RowActions
                      record={customers[String(r.id)] ?? String(r.id)}
                      actions={[
                        {
                          kind: 'remove',
                          disabled: write.isPending,
                          onClick: () =>
                            write.mutate(
                              {
                                method: 'delete',
                                path: `${self}/customers/${encodeURIComponent(String(r.id))}`,
                              },
                              { onSuccess: () => toast({ title: 'Customer removed' }) },
                            ),
                        },
                      ]}
                    />
                  ) : null,
              },
            ]}
          />
        </Box>
      ) : null}
      {write.error && !action ? <ErrorNote error={write.error} /> : null}
      {hasPermission(principal, 'pricing.history.view') ? (
        <Box>
          <CardHeader title="Version history" />
          <DataTable
            caption="Version history"
            rows={history.data ?? []}
            loading={history.isPending}
            rowKey={(r) => String(r.id)}
            emptyTitle="No history"
            columns={[
              { key: 'v', header: 'Version', cell: (r) => `v${d(r.version)}` },
              { key: 's', header: 'Status', cell: (r) => <Status s={r.status} /> },
              { key: 'e', header: 'Effective', cell: (r) => period(r.effectiveFrom, r.effectiveTo) },
              { key: 'a', header: 'Saved', cell: (r) => dt(r.createdAtUtc) },
            ]}
          />
        </Box>
      ) : null}
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
      <QueryActionDialog action={qa} onClose={() => setQa(undefined)} write={write} />
    </div>
  );
}
