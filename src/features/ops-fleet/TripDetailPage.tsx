import { Link, useParams } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { DecisionButton } from '@/shared/ui/DecisionButton';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { ErrorNote, type Option } from '@/features/master-data/master-ui';
import {
  ActionDialog,
  d,
  dt,
  newIdempotencyKey,
  type ActionSpec,
  type Row,
} from '@/features/ops-shared/ops-ui';
import { expenseColumns } from './FleetRegisters';
import {
  ALLOWANCE_TYPE,
  DRIVER,
  EQUIPMENT,
  EVENT_TYPES,
  FLEET,
  FLEET_PERM,
  ROUTE,
  UOM,
  VEHICLE,
  VENDOR,
  CURRENCY,
  fleetTone,
  nowLocal,
  statusLabel,
  tripPath,
  useFleetGet,
  useFleetWrite,
  type TripDetail,
} from './fleet-api';
import { PrintExportActions } from '@/features/documents/PrintButton';
import { OpenEditorFromLink } from '@/shared/ui/edit-link';
import { TRIP_EDITABLE } from './fleet-api';

/**
 * OP009.03–.05, .10 trip workspace — GET /fleet/trips/{id} (FleetTripDetailDto) and every trip
 * action in FleetEndpoints.cs L174–L327. Buttons follow the server's state rules
 * (FleetService.cs / FleetService.AllocationAndDispatch.cs); the server still decides.
 */
const ALLOCATABLE = ['Draft', 'Scheduled', 'Allocated'];
const DISPATCHABLE = ['Scheduled', 'Allocated'];
const TRACKABLE = ['Dispatched', 'InTransit', 'Arrived', 'PartiallyDelivered'];
const POD_OPEN = ['Dispatched', 'InTransit', 'Arrived', 'PartiallyDelivered'];
const ENDED = ['Completed', 'Cancelled'];

const col = <T extends Row>(key: string, header: string, cell: (r: T) => ReactNode, mobile = true) =>
  ({ key, header, cell, hideOnMobile: !mobile }) as Column<T>;

export function TripDetailPage() {
  const { tripId } = useParams({ strict: false });
  const id = String(tripId ?? '');
  const { principal } = useSession();
  const can = (p: string) => hasPermission(principal, FLEET_PERM(p));
  const q = useFleetGet<TripDetail>(tripPath(id));
  const write = useFleetWrite();
  const [tab, setTab] = useState('legs');
  const [action, setAction] = useState<ActionSpec>();

  if (q.error)
    return (
      <div>
        <PageHeader title="Trip" crumbs={[{ label: 'Fleet', to: '/ops/fleet' }, { label: 'Trip' }]} />
        <ErrorNote error={q.error} />
      </div>
    );
  if (!q.data) return <StatusMessage kind="loading" title="Loading trip…" />;
  const { trip, legs, bookings, events, deliveryEvidence, expenses, costVisible } = q.data;
  const st = trip.operationalStatus;
  const stamp = trip.concurrencyStamp;
  const legOptions: Option[] = legs.map((l) => ({
    value: String(l.id),
    label: `Leg ${d(l.sequenceNumber)}: ${d(l.pickupPoint)} → ${d(l.deliveryPoint)}`,
  }));
  const open = (a: ActionSpec) => setAction(a);
  // The Edit button and a list row's Edit link (UX-006) open the same editor, on the same rule.
  const canEditTrip = TRIP_EDITABLE.includes(st) && can('trip_manage');
  const editSpec = (): ActionSpec => ({
    title: `Edit trip ${trip.tripNumber}`,
    schema: 'UpdateFleetTripRequest',
    exclude: ['concurrencyStamp'],
    required: ['plannedDepartureUtc', 'plannedArrivalUtc', 'cargoQuantity'],
    extra: { concurrencyStamp: stamp },
    initial: trip,
    lookups: { routeId: ROUTE, requiredCapacityUom: UOM },
    method: 'put',
    path: tripPath(id),
    submitLabel: 'Save trip',
    done: 'Trip saved',
  });
  const btn = (
    label: string,
    show: boolean,
    a: () => ActionSpec,
    variant: 'primary' | 'secondary' | 'danger' = 'secondary',
  ) =>
    show ? (
      <Button variant={variant} onClick={() => open(a())}>
        {label}
      </Button>
    ) : null;

  const actions = (
    <div className="flex flex-wrap gap-2">
      <PrintExportActions
        documents={[{ code: 'FLEET_TRIP_SHEET', label: 'Trip sheet' }]}
        sourceResourceId={trip.id}
        sourceLabel={trip.tripNumber}
      />
      {btn('Edit', canEditTrip, editSpec)}
      {btn('Schedule', st === 'Draft' && can('trip_schedule'), () => ({
        title: `Schedule ${trip.tripNumber}`,
        description: 'Moves the draft trip to Scheduled so resources can be allocated.',
        schema: 'FleetActionConcurrencyRequest',
        include: [],
        extra: { concurrencyStamp: stamp, reason: null, idempotencyKey: newIdempotencyKey() },
        path: tripPath(id, '/schedule'),
        submitLabel: 'Schedule',
        done: 'Trip scheduled',
      }))}
      {btn('Allocate resources', ALLOCATABLE.includes(st) && can('resource_allocate'), () => ({
        title: `Allocate resources to ${trip.tripNumber}`,
        description:
          'Choose at least one vehicle, driver or equipment. The server refuses resources that are already booked, in maintenance or have expired documents.',
        schema: 'AllocateFleetResourcesRequest',
        exclude: ['concurrencyStamp', 'idempotencyKey', 'dedicatedReservationId'],
        required: ['startUtc', 'endUtc'],
        extra: { concurrencyStamp: stamp, dedicatedReservationId: null, idempotencyKey: newIdempotencyKey() },
        initial: {
          startUtc: trip.plannedDepartureUtc,
          endUtc: trip.plannedArrivalUtc,
          vehicleId: trip.assignedVehicleId,
          driverId: trip.assignedDriverId,
          equipmentId: trip.assignedEquipmentId,
        },
        lookups: { vehicleId: VEHICLE, driverId: DRIVER, equipmentId: EQUIPMENT },
        path: tripPath(id, '/allocate'),
        submitLabel: 'Allocate',
        done: 'Resources allocated',
        check: (b) =>
          !b.vehicleId && !b.driverId && !b.equipmentId
            ? 'Choose at least one vehicle, driver or equipment'
            : String(b.endUtc) <= String(b.startUtc)
              ? 'End must be after start'
              : undefined,
      }))}
      {btn(
        'Replace resources',
        !ENDED.includes(st) && !!(trip.assignedVehicleId || trip.assignedDriverId) && can('resource_replace'),
        () => ({
          title: `Replace resources on ${trip.tripNumber}`,
          description:
            'Releases the current booking and books the replacements. To hand the rest of the trip to a vendor instead, tick “Convert remaining to vendor” and enter the vendor cost.',
          schema: 'ReplaceFleetResourceRequest',
          exclude: ['concurrencyStamp', 'idempotencyKey'],
          required: ['replacementReason'],
          extra: { concurrencyStamp: stamp, idempotencyKey: newIdempotencyKey() },
          lookups: {
            newVehicleId: VEHICLE,
            newDriverId: DRIVER,
            replacementVendorId: VENDOR,
            currency: CURRENCY,
          },
          path: tripPath(id, '/replace-resources'),
          submitLabel: 'Replace',
          done: 'Resources replaced',
        }),
      )}
      {btn(
        'Dispatch',
        DISPATCHABLE.includes(st) && can('dispatch'),
        () => ({
          title: `Dispatch ${trip.tripNumber}`,
          description:
            'Needs an allocated vehicle and driver. Dispatch is blocked while a mandatory document is expired or the vehicle is in maintenance.',
          schema: 'DispatchTripRequest',
          exclude: ['concurrencyStamp', 'idempotencyKey'],
          required: ['actualDispatchUtc', 'openingOdometer', 'odometerUom'],
          extra: { concurrencyStamp: stamp, idempotencyKey: newIdempotencyKey() },
          initial: { actualDispatchUtc: nowLocal(), odometerUom: 'KM' },
          lookups: { odometerUom: UOM },
          path: tripPath(id, '/dispatch'),
          submitLabel: 'Dispatch',
          done: 'Trip dispatched',
          check: () =>
            !trip.assignedVehicleId || !trip.assignedDriverId
              ? 'Allocate a vehicle and a driver before dispatch'
              : undefined,
        }),
        'primary',
      )}
      {btn('Record event', TRACKABLE.includes(st) && can('tracking_update'), () => ({
        title: `Tracking event on ${trip.tripNumber}`,
        description: 'Location update moves the trip to In transit; Arrived marks it arrived.',
        schema: 'RecordTripTrackingEventRequest',
        exclude: ['idempotencyKey'],
        required: ['eventType', 'eventTimestampUtc'],
        extra: { idempotencyKey: newIdempotencyKey() },
        initial: { eventTimestampUtc: nowLocal() },
        choices: { eventType: EVENT_TYPES },
        options: { tripLegId: legOptions },
        path: tripPath(id, '/events'),
        submitLabel: 'Record event',
        done: 'Event recorded',
      }))}
      {btn(
        'Submit POD',
        POD_OPEN.includes(st) && can('trip_complete'),
        () => ({
          title: `Proof of delivery for ${trip.tripNumber}`,
          description:
            'Attachments are checked on the server; an unverified attachment cannot complete the trip.',
          schema: 'SubmitDeliveryEvidenceRequest',
          exclude: ['concurrencyStamp', 'idempotencyKey', 'attachmentVerified', 'attachmentId'],
          required: ['deliveredQuantity', 'deliveryDateUtc', 'recipientName'],
          extra: {
            concurrencyStamp: stamp,
            attachmentVerified: false,
            attachmentId: null,
            idempotencyKey: newIdempotencyKey(),
          },
          initial: { deliveryDateUtc: nowLocal(), evidenceType: 'POD' },
          options: { tripLegId: legOptions },
          path: tripPath(id, '/pod'),
          submitLabel: 'Submit POD',
          done: 'Proof of delivery submitted',
          check: (b) =>
            Number(b.deliveredQuantity) < 0 ? 'Delivered quantity cannot be negative' : undefined,
        }),
        'primary',
      )}
      {btn(
        'Cancel trip',
        !ENDED.includes(st) && can('trip_manage'),
        () => ({
          title: `Cancel ${trip.tripNumber}`,
          description: 'Releases its resource bookings. This cannot be undone.',
          schema: 'FleetActionConcurrencyRequest',
          include: ['reason'],
          required: ['reason'],
          extra: { concurrencyStamp: stamp, idempotencyKey: newIdempotencyKey() },
          path: tripPath(id, '/cancel'),
          submitLabel: 'Cancel trip',
          tone: 'danger',
          cancelLabel: 'Keep trip',
          done: 'Trip cancelled',
        }),
        'danger',
      )}
    </div>
  );

  const tripCtx = {
    tripId: id,
    jobId: trip.jobId,
    jobServiceLineId: trip.jobServiceLineId,
    vehicleId: trip.assignedVehicleId,
    driverId: trip.assignedDriverId,
  };
  const expenseButtons = (
    <>
      {btn('Add trip expense', can('expense_manage'), () => ({
        title: `Expense on ${trip.tripNumber}`,
        description: 'Enter a unit amount with quantity, or a fixed total.',
        schema: 'CreateTripExpenseRequest',
        exclude: [
          'tripId',
          'jobId',
          'jobServiceLineId',
          'vehicleId',
          'driverId',
          'expenseTypeId',
          'idempotencyKey',
        ],
        required: ['expenseDateUtc', 'currency'],
        extra: { ...tripCtx, expenseTypeId: null, idempotencyKey: newIdempotencyKey() },
        initial: { expenseDateUtc: nowLocal(), quantity: 1 },
        lookups: { currency: CURRENCY, unitOfMeasure: UOM },
        path: `${FLEET}/expenses`,
        submitLabel: 'Add expense',
        done: 'Expense added',
        check: (b) =>
          b.fixedTotalAmount == null && (b.unitAmount == null || b.quantity == null)
            ? 'Enter a fixed total, or a quantity and unit amount'
            : undefined,
      }))}
      {btn('Fuel', !!trip.assignedVehicleId && can('fuel_mileage'), () => ({
        title: `Fuel for ${trip.tripNumber}`,
        schema: 'CreateFuelEntryRequest',
        exclude: ['vehicleId', 'tripId', 'fuelTypeId', 'idempotencyKey'],
        required: ['quantity', 'unitOfMeasure', 'unitPrice', 'currency', 'fuelDateUtc'],
        extra: {
          vehicleId: trip.assignedVehicleId,
          tripId: id,
          fuelTypeId: null,
          idempotencyKey: newIdempotencyKey(),
        },
        initial: { fuelDateUtc: nowLocal() },
        lookups: { currency: CURRENCY, unitOfMeasure: UOM },
        path: `${FLEET}/fuel`,
        submitLabel: 'Record fuel',
        done: 'Fuel recorded',
        check: (b) => (Number(b.quantity) <= 0 ? 'Fuel quantity must be more than zero' : undefined),
      }))}
      {btn('Toll / parking', can('expense_manage'), () => ({
        title: `Toll or parking on ${trip.tripNumber}`,
        schema: 'CreateTollParkingRequest',
        exclude: ['tripId', 'vehicleId', 'driverId', 'expenseTypeId', 'idempotencyKey'],
        required: ['transactionDateUtc', 'amount', 'currency'],
        extra: {
          tripId: id,
          vehicleId: trip.assignedVehicleId,
          driverId: trip.assignedDriverId,
          expenseTypeId: null,
          idempotencyKey: newIdempotencyKey(),
        },
        initial: { transactionDateUtc: nowLocal() },
        lookups: { currency: CURRENCY },
        path: `${FLEET}/tolls`,
        submitLabel: 'Record',
        done: 'Toll recorded',
      }))}
      {btn('Driver allowance', !!trip.assignedDriverId && can('allowance_manage'), () => ({
        title: `Driver allowance on ${trip.tripNumber}`,
        description: 'Leave the amount blank to use the allowance type rate.',
        schema: 'CreateDriverAllowanceRequest',
        exclude: ['driverId', 'tripId', 'jobId', 'jobServiceLineId', 'idempotencyKey'],
        required: ['allowanceTypeId', 'effectiveDate', 'units'],
        extra: {
          driverId: trip.assignedDriverId,
          tripId: id,
          jobId: trip.jobId,
          jobServiceLineId: trip.jobServiceLineId,
          idempotencyKey: newIdempotencyKey(),
        },
        lookups: { allowanceTypeId: ALLOWANCE_TYPE, currency: CURRENCY },
        path: `${FLEET}/allowances`,
        submitLabel: 'Add allowance',
        done: 'Allowance added',
        check: (b) => (Number(b.units) <= 0 ? 'Units must be more than zero' : undefined),
      }))}
    </>
  );

  const bookingCols: Column<Row>[] = [
    col('res', 'Resource', (r) => d(r.resourceType)),
    col('purpose', 'Purpose', (r) => d(r.allocationPurpose), false),
    col('from', 'From', (r) => dt(r.startUtc)),
    col('to', 'To', (r) => dt(r.endUtc), false),
    col('status', 'Status', (r) => (
      <Badge tone={fleetTone(String(r.bookingStatus))}>{statusLabel(String(r.bookingStatus ?? ''))}</Badge>
    )),
    col('act', '', (r) =>
      ['Reserved', 'Active'].includes(String(r.bookingStatus)) && can('resource_allocate') ? (
        <DecisionButton
          kind="release"
          onClick={() =>
            open({
              title: 'Release booking',
              schema: 'FleetActionConcurrencyRequest',
              include: ['reason'],
              required: ['reason'],
              extra: { concurrencyStamp: r.concurrencyStamp, idempotencyKey: newIdempotencyKey() },
              path: `${FLEET}/bookings/${encodeURIComponent(String(r.id))}/release`,
              submitLabel: 'Release',
              done: 'Booking released',
            })
          }
        />
      ) : null,
    ),
  ];

  const podCols: Column<Row>[] = [
    col('date', 'Delivered', (r) => dt(r.deliveryDateUtc)),
    col('qty', 'Quantity', (r) => `${d(r.deliveredQuantity)} ${d(r.unitOfMeasure)}`),
    col('to', 'Recipient', (r) => d(r.recipientName), false),
    col('doc', 'Reference', (r) => d(r.documentReference), false),
    col('att', 'Attachment', (r) => (r.attachmentVerified ? 'Verified' : 'Not verified'), false),
    col('status', 'Status', (r) => (
      <div className="flex flex-col items-start gap-1">
        <Badge tone={fleetTone(String(r.verificationStatus))}>{d(r.verificationStatus)}</Badge>
        {r.hasShortageOrDamage ? <Badge tone="warning">Shortage / damage</Badge> : null}
        {r.rejectionReason ? (
          <span className="text-caption text-fg-muted">{String(r.rejectionReason)}</span>
        ) : null}
      </div>
    )),
    col('act', '', (r) => (
      <div className="flex flex-nowrap items-center justify-end gap-1.5">
        {r.verificationStatus === 'Pending' && can('pod_verify') ? (
          <>
            <DecisionButton
              kind="verify"
              onClick={() =>
                open({
                  title: 'Verify proof of delivery',
                  description: 'Verifying records the delivered quantity against the job line.',
                  schema: 'VerifyPodRequest',
                  include: ['closingOdometer'],
                  extra: {
                    concurrencyStamp: r.concurrencyStamp,
                    approve: true,
                    rejectionReason: null,
                    idempotencyKey: newIdempotencyKey(),
                  },
                  path: tripPath(id, `/pod/${encodeURIComponent(String(r.id))}/verify`),
                  submitLabel: 'Verify',
                  done: 'Proof of delivery verified',
                })
              }
            />
            <DecisionButton
              kind="reject"
              onClick={() =>
                open({
                  title: 'Reject proof of delivery',
                  schema: 'VerifyPodRequest',
                  include: ['rejectionReason'],
                  required: ['rejectionReason'],
                  extra: {
                    concurrencyStamp: r.concurrencyStamp,
                    approve: false,
                    closingOdometer: null,
                    idempotencyKey: newIdempotencyKey(),
                  },
                  path: tripPath(id, `/pod/${encodeURIComponent(String(r.id))}/verify`),
                  submitLabel: 'Reject',
                  tone: 'danger',
                  cancelLabel: 'Back',
                  done: 'Proof of delivery rejected',
                })
              }
            />
          </>
        ) : null}
        {r.completionRecordId && can('trip_correct') ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              open({
                title: 'Correct delivered quantity',
                description:
                  'Posts a correction against the verified completion. Use a negative quantity to reduce it.',
                schema: 'CorrectTripCompletionRequest',
                include: ['quantityDelta', 'reason'],
                required: ['quantityDelta', 'reason'],
                extra: {
                  concurrencyStamp: stamp,
                  parentCompletionId: r.completionRecordId,
                  idempotencyKey: newIdempotencyKey(),
                },
                path: tripPath(id, '/correct-completion'),
                submitLabel: 'Correct',
                done: 'Completion corrected',
                check: (b) =>
                  Number(b.quantityDelta) === 0 ? 'Enter a non-zero quantity change' : undefined,
              })
            }
          >
            Correct
          </Button>
        ) : null}
      </div>
    )),
  ];

  return (
    <div className="space-y-5">
      <OpenEditorFromLink onOpen={canEditTrip ? () => open(editSpec()) : undefined} />
      <PageHeader
        title={trip.tripNumber}
        crumbs={[{ label: 'Fleet', to: '/ops/fleet' }, { label: trip.tripNumber }]}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={fleetTone(st)}>{statusLabel(st)}</Badge>
            <Badge tone="neutral">Evidence: {statusLabel(trip.evidenceStatus)}</Badge>
            <Badge tone="neutral">{d(trip.deliveryProgressPercent)}% delivered</Badge>
          </div>
        }
        actions={actions}
      />

      <Card>
        <CardBody>
          <DescriptionList
            columns={3}
            items={[
              {
                label: 'Job',
                value: (
                  <Link to="/ops/jobs/$jobId" params={{ jobId: trip.jobId }} className="text-brand underline">
                    Open job
                  </Link>
                ),
              },
              { label: 'Transport mode', value: d(trip.transportMode) },
              { label: 'Execution', value: d(trip.executionMethodCode) },
              { label: 'Pickup', value: d(trip.pickupLocation) },
              { label: 'Delivery', value: d(trip.deliveryLocation) },
              {
                label: 'Cargo',
                value: `${d(trip.cargoQuantity)} ${trip.cargoUom} · ${d(trip.cargoDescription)}`,
              },
              { label: 'Planned departure', value: dt(trip.plannedDepartureUtc) },
              { label: 'Planned arrival', value: dt(trip.plannedArrivalUtc) },
              { label: 'Revised arrival', value: dt(trip.revisedExpectedArrivalUtc) },
              { label: 'Actual departure', value: dt(trip.actualDepartureUtc) },
              { label: 'Actual arrival', value: dt(trip.actualArrivalUtc) },
              { label: 'Odometer', value: `${d(trip.openingOdometer)} → ${d(trip.closingOdometer)}` },
              { label: 'Delay reason', value: d(trip.delayReason) },
              { label: 'Cancellation reason', value: d(trip.cancellationReason) },
            ]}
          />
        </CardBody>
      </Card>

      <Card>
        <div className="px-5 pt-3">
          <Tabs
            label="Trip sections"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'legs', label: 'Legs', count: legs.length },
              { value: 'resources', label: 'Resources', count: bookings.length },
              { value: 'events', label: 'Tracking', count: events.length },
              { value: 'pod', label: 'Delivery evidence', count: deliveryEvidence.length },
              { value: 'expenses', label: 'Expenses', count: expenses.length },
            ]}
          />
        </div>
        <div className="p-5">
          {tab === 'legs' ? (
            <DataTable
              caption="Trip legs"
              rows={legs}
              rowKey={(r) => String(r.id)}
              emptyTitle="Single-leg trip"
              columns={[
                col('seq', '#', (r) => d(r.sequenceNumber)),
                col('route', 'Route', (r) => `${d(r.pickupPoint)} → ${d(r.deliveryPoint)}`),
                col(
                  'plan',
                  'Planned',
                  (r) => `${dt(r.plannedDepartureUtc)} – ${dt(r.plannedArrivalUtc)}`,
                  false,
                ),
                col('qty', 'Quantity', (r) => `${d(r.legQuantity)} ${d(r.unitOfMeasure)}`, false),
                col('st', 'Status', (r) => <Badge tone="neutral">{d(r.legStatus)}</Badge>),
              ]}
            />
          ) : null}
          {tab === 'resources' ? (
            <DataTable
              caption="Resource bookings"
              rows={bookings}
              rowKey={(r) => String(r.id)}
              emptyTitle="No resources allocated"
              columns={bookingCols}
            />
          ) : null}
          {tab === 'events' ? (
            <DataTable
              caption="Tracking events"
              rows={events}
              rowKey={(r) => String(r.id)}
              emptyTitle="No tracking events"
              emptyDescription="GPS telemetry is not connected; events are recorded by hand."
              columns={[
                col('when', 'When', (r) => dt(r.eventTimestampUtc)),
                col('type', 'Event', (r) => statusLabel(String(r.eventType ?? ''))),
                col('loc', 'Location', (r) => d(r.locationText)),
                col('delay', 'Delay / notes', (r) => d(r.delayReason ?? r.notes), false),
                col('src', 'Source', (r) => d(r.sourceType), false),
              ]}
            />
          ) : null}
          {tab === 'pod' ? (
            <DataTable
              caption="Delivery evidence"
              rows={deliveryEvidence}
              rowKey={(r) => String(r.id)}
              emptyTitle="No proof of delivery yet"
              columns={podCols}
            />
          ) : null}
          {tab === 'expenses' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">{expenseButtons}</div>
              <DataTable
                caption="Trip expenses"
                rows={expenses}
                rowKey={(r) => String(r.id)}
                emptyTitle="No expenses on this trip"
                columns={expenseColumns(can, open, {}, costVisible).filter((c) => c.key !== 'res')}
              />
            </div>
          ) : null}
        </div>
      </Card>
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}
