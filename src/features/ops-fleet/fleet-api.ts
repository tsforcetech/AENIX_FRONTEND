import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import type { Tone } from '@/shared/ui/Badge';
import type { LookupSpec } from '@/features/master-data/registry';
import type { Paged } from '@/features/ops-jobs/jobs-api';
import { useOpsWrite, type Row } from '@/features/ops-shared/ops-ui';

/**
 * Fleet (OP009) — FE-INT-03-C. Source (backend 6b001de):
 *   backend/src/Aenix.Modules/Fleet/Endpoints/FleetEndpoints.cs (group /api/v1/operations/fleet)
 *   backend/src/Aenix.Modules/Fleet/Application/DTOs/FleetDtos.cs (response DTOs)
 *   backend/src/Aenix.Modules/Fleet/Domain/FleetModels.cs (statuses, records)
 * Response view-models are source-cited and provisional (API-ISS-008). Trip access is
 * job/customer-scoped on the server; costs are masked without operations.fleet.cost_view.
 */
export const FLEET = '/api/v1/operations/fleet';
export const FLEET_PERM = (p: string) => `operations.fleet.${p}`;
export const tripPath = (id: string, sub = '') => `${FLEET}/trips/${encodeURIComponent(id)}${sub}`;

type Num = number | string;

/** FleetOverviewDto (FleetDtos.cs L1). */
export interface FleetOverview {
  windowStartUtc: string;
  windowEndUtc: string;
  totalVehicles: number;
  availableVehicles: number;
  allocatedVehicles: number;
  vehiclesInMaintenance: number;
  activeTrips: number;
  maintenanceDueCount: number;
  availableDrivers: number;
  expiringDocumentsCount: number;
  expiredDocumentsCount: number;
  openExceptionsCount: number;
  gpsTelemetryAvailable: boolean;
  availabilityMessage: string;
}

/** FleetTripListItemDto (FleetDtos.cs L33). */
/** Trip statuses whose header can still be edited (PUT trips/{id}); the detail page and the list share it. */
export const TRIP_EDITABLE: readonly string[] = ['Draft', 'Scheduled'];

export interface TripListItem {
  id: string;
  tripNumber: string;
  jobId: string;
  jobNumber: string;
  customerName: string;
  transportMode: string | null;
  vehicleCode: string | null;
  driverName: string | null;
  executionMethodCode: string;
  plannedDepartureUtc: string;
  plannedArrivalUtc: string;
  operationalStatus: string;
  deliveryProgressPercent: Num;
  evidenceStatus: string;
  concurrencyStamp: string;
}

/** FleetTrip (FleetModels.cs L57). */
export interface FleetTrip extends Row {
  id: string;
  tripNumber: string;
  jobId: string;
  jobServiceLineId: string;
  customerId: string;
  transportMode: string | null;
  routeId: string | null;
  pickupLocation: string | null;
  deliveryLocation: string | null;
  plannedDepartureUtc: string;
  plannedArrivalUtc: string;
  actualDepartureUtc: string | null;
  actualArrivalUtc: string | null;
  cargoDescription: string | null;
  cargoQuantity: Num;
  cargoUom: string;
  requiredCapacity: Num | null;
  requiredCapacityUom: string | null;
  executionMethodCode: string;
  operationalStatus: string;
  deliveryProgressPercent: Num;
  evidenceStatus: string;
  assignedVehicleId: string | null;
  assignedDriverId: string | null;
  assignedEquipmentId: string | null;
  openingOdometer: Num | null;
  closingOdometer: Num | null;
  delayReason: string | null;
  revisedExpectedArrivalUtc: string | null;
  cancellationReason: string | null;
  concurrencyStamp: string;
}

/** FleetTripDetailDto (FleetDtos.cs L58). */
export interface TripDetail {
  trip: FleetTrip;
  legs: Row[];
  bookings: Row[];
  events: Row[];
  deliveryEvidence: Row[];
  expenses: Row[];
  costVisible: boolean;
}

/** ResourceAvailabilityCalendarDto (FleetDtos.cs L394). */
export interface Availability {
  vehicles: (Row & { vehicleId: string; isAvailableInWindow: boolean; blockingReasons: string[] })[];
  drivers: (Row & { driverId: string; isAvailableInWindow: boolean; blockingReasons: string[] })[];
}

/** FleetStatuses.Trip (FleetModels.cs L5). */
export const TRIP_STATUSES = [
  'Draft',
  'Scheduled',
  'Allocated',
  'Dispatched',
  'InTransit',
  'Arrived',
  'PartiallyDelivered',
  'Completed',
  'Cancelled',
] as const;
/** RecordTripTrackingEventRequest.EventType (FleetDtos.cs, comment on the record). */
export const EVENT_TYPES = ['LocationUpdate', 'Arrived', 'Delay', 'Exception'] as const;
/** CreateResourceDocumentRequest.ResourceType (FleetDtos.cs). */
export const RESOURCE_TYPES = ['Vehicle', 'Driver', 'Equipment'] as const;
/** AllocateExpenseRequest.AllocationMode values handled by the server (CostsAndMaintenance.cs L264–L289). */
export const ALLOCATION_MODES = ['ApprovedManual', 'FormulaDriven'] as const;

export const VEHICLE: LookupSpec = { resource: 'vehicles', value: 'id' };
export const DRIVER: LookupSpec = { resource: 'drivers', value: 'id' };
export const EQUIPMENT: LookupSpec = { resource: 'equipment', value: 'id' };
export const CUSTOMER: LookupSpec = { resource: 'customers', value: 'id' };
export const CURRENCY: LookupSpec = { resource: 'currencies', value: 'isoCode' };
export const UOM: LookupSpec = { resource: 'uoms', value: 'code' };
export const ROUTE: LookupSpec = { resource: 'routes', value: 'id' };
export const DOCUMENT_TYPE: LookupSpec = { resource: 'document-types', value: 'id' };
export const ALLOWANCE_TYPE: LookupSpec = { resource: 'driver-allowance-types', value: 'id' };
export const COST_PROFILE: LookupSpec = { resource: 'cost-allocation-profiles', value: 'id' };
export const VENDOR: LookupSpec = { resource: 'vendors', value: 'id' };

export const statusLabel = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2');

export const fleetTone = (s: string): Tone =>
  (({
    Draft: 'neutral',
    Scheduled: 'info',
    Allocated: 'info',
    Dispatched: 'brand',
    InTransit: 'brand',
    Arrived: 'brand',
    PartiallyDelivered: 'warning',
    Completed: 'success',
    Cancelled: 'neutral',
    Reserved: 'info',
    Active: 'success',
    Released: 'neutral',
    Replaced: 'neutral',
    Pending: 'warning',
    Verified: 'success',
    Unverified: 'warning',
    Rejected: 'danger',
    Submitted: 'info',
    Approved: 'success',
    InProgress: 'brand',
    Closed: 'success',
    Due: 'warning',
    Overdue: 'danger',
  })[s] as Tone) ?? 'neutral';

export const fleetKey = ['ops', 'fleet'] as const;

export function useTrips(q: { search: string; status: string; page: number; pageSize: number }) {
  return useQuery<Paged<TripListItem>>({
    queryKey: [...fleetKey, 'trips', q],
    placeholderData: (prev) => prev,
    queryFn: ({ signal }) => {
      const p = new URLSearchParams();
      if (q.search.trim()) p.set('search', q.search.trim());
      if (q.status !== 'All') p.set('status', q.status);
      p.set('page', String(q.page));
      p.set('pageSize', String(q.pageSize));
      return api.get<Paged<TripListItem>>(`${FLEET}/trips?${p.toString()}`, { signal });
    },
  });
}

/** GET anything under the fleet group. */
export function useFleetGet<T>(path: string, enabled = true) {
  return useQuery({
    queryKey: [...fleetKey, path],
    enabled,
    retry: false,
    queryFn: ({ signal }) => api.get<T>(path, { signal }),
  });
}

export const useFleetWrite = () => useOpsWrite(fleetKey);

/** "Now" as a datetime-local input value (local time); the form converts it back to UTC on submit. */
export const nowLocal = () => {
  const n = new Date();
  return new Date(n.getTime() - n.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
