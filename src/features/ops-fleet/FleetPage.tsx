import { Link, useNavigate } from '@tanstack/react-router';
import { AlertTriangle, CarFront, FileWarning, Route as RouteIcon, UserCheck, Wrench } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination, type Column } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { KpiCard } from '@/shared/ui/KpiCard';
import { ListChromeReset, ListPage, MobileMeta, numberLinkClass, statusViews } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { ErrorNote } from '@/features/master-data/master-ui';
import {
  ActionDialog,
  Loadable,
  Section,
  dt,
  newIdempotencyKey,
  type ActionSpec,
} from '@/features/ops-shared/ops-ui';
import {
  DocumentsRegister,
  ExpensesRegister,
  MaintenanceRegister,
  OdometerRegister,
  type Names,
} from './FleetRegisters';
import { TripCreateForm } from './TripCreateForm';
import {
  CUSTOMER,
  DRIVER,
  FLEET,
  FLEET_PERM,
  TRIP_EDITABLE,
  TRIP_STATUSES,
  VEHICLE,
  fleetTone,
  statusLabel,
  useFleetGet,
  useFleetWrite,
  useTrips,
  type Availability,
  type FleetOverview,
  type TripListItem,
} from './fleet-api';
import { usePrintRowAction } from '@/features/ops-shared/row-print';
import { actionsColumn } from '@/shared/ui/RowActions';
import { EDIT_SEARCH } from '@/shared/ui/edit-link';

const PAGE_SIZE = 25;

const TripStatus = ({ r }: { r: TripListItem }) => (
  <Badge tone={fleetTone(r.operationalStatus)}>{statusLabel(r.operationalStatus)}</Badge>
);

const tripColumns: Column<TripListItem>[] = [
  {
    key: 'plan',
    header: 'Planned',
    hideOnMobile: true,
    cell: (r) => <span className="whitespace-nowrap">{dt(r.plannedDepartureUtc)}</span>,
  },
  {
    key: 'trip',
    header: 'Trip',
    cell: (r) => (
      <div>
        <Link to="/ops/fleet/trips/$tripId" params={{ tripId: r.id }} className={numberLinkClass}>
          {r.tripNumber}
        </Link>
        <MobileMeta>
          {r.customerName} · {dt(r.plannedDepartureUtc)}
        </MobileMeta>
      </div>
    ),
  },
  { key: 'job', header: 'Reference', hideOnMobile: true, cell: (r) => `Job ${r.jobNumber}` },
  { key: 'customer', header: 'Customer', hideOnMobile: true, cell: (r) => r.customerName },
  {
    key: 'resources',
    header: 'Vehicle / driver',
    hideOnMobile: true,
    cell: (r) => `${r.vehicleCode ?? '—'} · ${r.driverName ?? '—'}`,
  },
  {
    key: 'status',
    header: 'Status',
    cell: (r) => (
      <div className="flex flex-col items-start gap-1">
        <TripStatus r={r} />
        <span className="text-caption text-fg-muted">
          {String(r.deliveryProgressPercent)}% delivered · {statusLabel(r.evidenceStatus)}
        </span>
      </div>
    ),
  },
];

/** OP009 fleet workspace (live): overview, trips, availability and the fleet registers. */
export function FleetPage() {
  const { principal } = useSession();
  const navigate = useNavigate();
  const can = (p: string) => hasPermission(principal, FLEET_PERM(p));
  const [tab, setTab] = useState('trips');
  const [creating, setCreating] = useState(false);
  const [action, setAction] = useState<ActionSpec>();
  const write = useFleetWrite();
  const canOverview = can('overview');
  const overview = useFleetGet<FleetOverview>(`${FLEET}/overview`, canOverview);
  const availability = useFleetGet<Availability>(`${FLEET}/availability`, canOverview);
  const names = useMemo<Names>(() => {
    const m: Names = {};
    for (const v of availability.data?.vehicles ?? [])
      m[v.vehicleId] = `${String(v.vehicleCode)} (${String(v.registrationNumber)})`;
    for (const r of availability.data?.drivers ?? []) m[r.driverId] = String(r.fullName);
    return m;
  }, [availability.data]);

  if (!canOverview && !can('trip_view'))
    return (
      <div>
        <PageHeader title="Fleet" />
        <StatusMessage kind="denied" title="You do not have permission to view the fleet" />
      </div>
    );

  const o = overview.data;
  const tabs = [
    { value: 'trips', label: 'Trips' },
    ...(canOverview
      ? [
          { value: 'availability', label: 'Availability' },
          { value: 'expenses', label: 'Expenses' },
          { value: 'odometer', label: 'Odometer' },
          { value: 'maintenance', label: 'Maintenance' },
          { value: 'documents', label: 'Documents' },
        ]
      : []),
  ];

  const reserve = (): ActionSpec => ({
    title: 'Dedicated vehicle reservation',
    description:
      'Reserves a vehicle (and optionally a driver) for one customer over a period. The reservation number is assigned automatically.',
    schema: 'CreateDedicatedReservationRequest',
    exclude: ['idempotencyKey', 'contractId', 'customerProjectId', 'reservationNumber'],
    required: ['vehicleId', 'customerId', 'startUtc', 'endUtc'],
    extra: {
      reservationNumber: null,
      contractId: null,
      customerProjectId: null,
      idempotencyKey: newIdempotencyKey(),
    },
    lookups: { vehicleId: VEHICLE, driverId: DRIVER, customerId: CUSTOMER },
    path: `${FLEET}/dedicated-reservations`,
    submitLabel: 'Reserve',
    done: 'Vehicle reserved',
    check: (b) => (String(b.endUtc) <= String(b.startUtc) ? 'End must be after start' : undefined),
  });
  return (
    <ListPage
      title="Fleet"
      description="Trips, vehicles, drivers, maintenance and documents."
      newLabel="New trip"
      onNew={can('trip_manage') ? () => setCreating(true) : undefined}
      moreItems={
        can('trip_schedule') ? [{ label: 'Reserve vehicle', onSelect: () => setAction(reserve()) }] : []
      }
    >
      <div className="space-y-5">
        {canOverview ? (
          overview.error ? (
            <ErrorNote error={overview.error} />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <KpiCard
                  label="Vehicles available"
                  value={o ? `${o.availableVehicles} / ${o.totalVehicles}` : '…'}
                  icon={<CarFront />}
                  footnote={
                    o
                      ? `${o.allocatedVehicles} allocated · ${o.vehiclesInMaintenance} in maintenance`
                      : undefined
                  }
                />
                <KpiCard
                  label="Active trips"
                  value={o?.activeTrips ?? '…'}
                  icon={<RouteIcon />}
                  footnote={o ? `${o.openExceptionsCount} open exceptions` : undefined}
                />
                <KpiCard label="Drivers available" value={o?.availableDrivers ?? '…'} icon={<UserCheck />} />
                <KpiCard label="Maintenance due" value={o?.maintenanceDueCount ?? '…'} icon={<Wrench />} />
                <KpiCard
                  label="Documents expiring"
                  value={o?.expiringDocumentsCount ?? '…'}
                  icon={<FileWarning />}
                  footnote={o ? `${o.expiredDocumentsCount} already expired` : undefined}
                />
                <KpiCard
                  label="Open exceptions"
                  value={o?.openExceptionsCount ?? '…'}
                  icon={<AlertTriangle />}
                />
              </div>
              {o?.availabilityMessage ? (
                <p className="text-body-s text-fg-muted">
                  {o.availabilityMessage}
                  {o.gpsTelemetryAvailable
                    ? ''
                    : ' GPS telemetry is not connected; tracking is recorded by hand.'}
                </p>
              ) : null}
            </>
          )
        ) : null}

        <Card>
          <div className="px-5 pt-3">
            <Tabs label="Fleet sections" value={tab} onChange={setTab} items={tabs} />
          </div>
          {tab === 'trips' ? (
            <TripsTab
              onOpen={(id) => void navigate({ to: '/ops/fleet/trips/$tripId', params: { tripId: id } })}
            />
          ) : null}
          <ListChromeReset>
            <div className={tab === 'trips' ? 'hidden' : 'p-5'}>
              {tab === 'availability' ? <AvailabilityTab q={availability} /> : null}
              {tab === 'expenses' ? <ExpensesRegister can={can} open={setAction} names={names} /> : null}
              {tab === 'odometer' ? <OdometerRegister can={can} open={setAction} names={names} /> : null}
              {tab === 'maintenance' ? (
                <MaintenanceRegister can={can} open={setAction} names={names} />
              ) : null}
              {tab === 'documents' ? <DocumentsRegister can={can} open={setAction} names={names} /> : null}
            </div>
          </ListChromeReset>
        </Card>

        <Dialog open={creating} onClose={() => setCreating(false)} title="New trip" size="lg">
          {creating ? (
            <TripCreateForm
              onDone={(id) => {
                setCreating(false);
                if (id) void navigate({ to: '/ops/fleet/trips/$tripId', params: { tripId: id } });
              }}
            />
          ) : null}
        </Dialog>
        <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
      </div>
    </ListPage>
  );
}

function TripsTab({ onOpen }: { onOpen: (id: string) => void }) {
  const [status, setStatus] = useState('All');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const list = useTrips({ search, status, page, pageSize: PAGE_SIZE });
  const { principal } = useSession();
  const canEditTrip = hasPermission(principal, FLEET_PERM('trip_manage'));
  const printAction = usePrintRowAction<TripListItem>(
    'FLEET_TRIP_SHEET',
    (r) => r.id,
    (r) => r.tripNumber,
  );
  return (
    <ListPage
      level={2}
      framed={false}
      title="Trips"
      views={statusViews('Trips', TRIP_STATUSES, statusLabel, 'All')}
      view={status}
      onView={(s) => {
        setStatus(s);
        setPage(1);
      }}
      search={search}
      onSearch={(s) => {
        setSearch(s);
        setPage(1);
      }}
      searchPlaceholder="Trip or job number"
    >
      {list.error ? (
        <div className="p-5">
          <ErrorNote error={list.error} />
        </div>
      ) : (
        <DataTable
          caption="Trips"
          columns={[
            ...tripColumns,
            actionsColumn<TripListItem>(
              (r) => r.tripNumber,
              (r) => [
                { kind: 'open', to: '/ops/fleet/trips/$tripId', params: { tripId: r.id } },
                // Same rule as the trip page's Edit button.
                TRIP_EDITABLE.includes(r.operationalStatus) &&
                  canEditTrip && {
                    kind: 'edit',
                    to: '/ops/fleet/trips/$tripId',
                    params: { tripId: r.id },
                    search: EDIT_SEARCH,
                  },
                printAction(r),
              ],
            ),
          ]}
          rows={list.data?.items}
          loading={list.isPending}
          rowKey={(r) => r.id}
          onRowClick={(r) => onOpen(r.id)}
          emptyTitle={search || status !== 'All' ? 'No trips match' : 'No trips yet'}
          emptyDescription="Use “New trip” to plan a trip for a confirmed job."
          footer={
            list.data ? (
              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                total={list.data.totalCount}
                onPageChange={setPage}
              />
            ) : undefined
          }
        />
      )}
    </ListPage>
  );
}

function AvailabilityTab({ q }: { q: { data?: Availability; error: unknown; isPending: boolean } }) {
  const reasons = (r: { isAvailableInWindow: boolean; blockingReasons: string[] }) =>
    r.isAvailableInWindow ? (
      <Badge tone="success">Available</Badge>
    ) : (
      <div className="flex flex-col items-start gap-1">
        <Badge tone="warning">Unavailable</Badge>
        <span className="text-caption text-fg-muted">{r.blockingReasons.join('; ') || '—'}</span>
      </div>
    );
  return (
    <Loadable q={q}>
      {(a) => (
        <div className="space-y-8">
          <Section title="Vehicles">
            <DataTable
              caption="Vehicle availability"
              rows={a.vehicles}
              rowKey={(r) => r.vehicleId}
              emptyTitle="No vehicles"
              emptyDescription="Vehicles are set up in master data (Vehicles)."
              columns={[
                {
                  key: 'v',
                  header: 'Vehicle',
                  cell: (r) => (
                    <div>
                      <p className="font-medium">{String(r.vehicleCode)}</p>
                      <p className="text-caption text-fg-muted">{String(r.registrationNumber)}</p>
                    </div>
                  ),
                },
                {
                  key: 'own',
                  header: 'Ownership',
                  hideOnMobile: true,
                  cell: (r) => statusLabel(String(r.ownershipType)),
                },
                {
                  key: 'safety',
                  header: 'Safety',
                  hideOnMobile: true,
                  cell: (r) => statusLabel(String(r.operationalSafetyStatus)),
                },
                { key: 'a', header: 'In window', cell: reasons },
              ]}
            />
          </Section>
          <Section title="Drivers">
            <DataTable
              caption="Driver availability"
              rows={a.drivers}
              rowKey={(r) => r.driverId}
              emptyTitle="No drivers"
              emptyDescription="Drivers are set up in master data (Drivers)."
              columns={[
                {
                  key: 'd',
                  header: 'Driver',
                  cell: (r) => (
                    <div>
                      <p className="font-medium">{String(r.fullName)}</p>
                      <p className="text-caption text-fg-muted">{String(r.driverCode)}</p>
                    </div>
                  ),
                },
                {
                  key: 'lic',
                  header: 'Licence expiry',
                  hideOnMobile: true,
                  cell: (r) => (r.licenseExpiry ? String(r.licenseExpiry) : '—'),
                },
                { key: 'a', header: 'In window', cell: reasons },
              ]}
            />
          </Section>
        </div>
      )}
    </Loadable>
  );
}
