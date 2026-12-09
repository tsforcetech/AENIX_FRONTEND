import { useState } from 'react';
import { SelectField } from '@/shared/ui/Field';
import { PickField } from '@/features/master-data/master-ui';
import { OpsForm } from '@/features/ops-shared/fields';
import { useJobGet, useJobs, type Job } from '@/features/ops-jobs/jobs-api';
import { newIdempotencyKey } from '@/features/ops-shared/ops-ui';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { useToast } from '@/shared/ui/Toast';
import { FLEET, ROUTE, UOM, useFleetWrite } from './fleet-api';

/**
 * OP009.03 trip creation — POST /fleet/trips (CreateFleetTripRequest). A trip always executes a job
 * service line (Work Order = Job). Server rules (FleetService.cs L289–L335): the job must not be
 * Draft, Cancelled or Completed; the line must not be Cancelled or Completed; cargo quantity > 0;
 * arrival not before departure.
 */
const SHOWN = [
  'transportMode',
  'routeId',
  'pickupLocation',
  'deliveryLocation',
  'plannedDepartureUtc',
  'plannedArrivalUtc',
  'cargoDescription',
  'cargoQuantity',
  'cargoUom',
  'cargoWeightKg',
  'cargoVolumeCbm',
  'requiredCapacity',
  'requiredCapacityUom',
  'vehicleRequirement',
  'driverRequirement',
  'equipmentRequirement',
];

export function TripCreateForm({ onDone }: { onDone: (id?: string) => void }) {
  const write = useFleetWrite();
  const toast = useToast();
  const jobs = useJobs({ search: '', status: 'All', page: 1, pageSize: 100 });
  const [jobId, setJobId] = useState('');
  const [picked, setPicked] = useState('');
  const [idem] = useState(newIdempotencyKey);
  const job = useJobGet<Job>(jobId, '', !!jobId);
  const eligibleJobs = (jobs.data?.items ?? []).filter(
    (j) => !['Draft', 'Cancelled', 'Completed'].includes(j.operationalStatus),
  );
  const lines = (job.data?.services ?? []).filter(
    (l) => !['Cancelled', 'Completed'].includes(l.operationalStatus),
  );
  // A job with a single open line needs no second choice.
  const lineId = picked || (lines.length === 1 ? lines[0]!.id : '');
  const setLineId = setPicked;
  const line = lines.find((l) => l.id === lineId);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <AutoNumberField label="Trip number" />
        <PickField
          searchable
          label="Job"
          required
          placeholder={jobs.isPending ? 'Loading jobs…' : 'Choose…'}
          hint={
            jobs.isError
              ? 'Job list unavailable for your account.'
              : 'Only confirmed jobs that are not completed or cancelled can get trips.'
          }
          options={eligibleJobs.map((j) => ({
            value: j.id,
            label: `${j.jobNumber} · ${j.customerName ?? j.customerCode ?? ''}`,
          }))}
          value={jobId}
          onChange={(v) => {
            setJobId(v);
            setLineId('');
          }}
        />
        <SelectField
          label="Job service line"
          required
          placeholder={!jobId ? 'Choose a job first' : job.isPending ? 'Loading…' : 'Choose…'}
          options={lines.map((l) => ({
            value: l.id,
            label:
              `${l.serviceCode ?? ''} ${l.description} (${String(l.remainingQuantity)} ${l.unitOfMeasure} left)`.trim(),
          }))}
          value={lineId}
          onChange={(e) => setLineId(e.target.value)}
        />
      </div>
      {line ? (
        <OpsForm
          key={lineId}
          schema="CreateFleetTripRequest"
          include={SHOWN}
          required={['plannedDepartureUtc', 'plannedArrivalUtc', 'cargoQuantity']}
          extra={{
            tripNumber: null,
            jobId,
            jobServiceLineId: lineId,
            executionComponentType: null,
            legs: null,
            idempotencyKey: idem,
          }}
          initial={{
            cargoQuantity: line.remainingQuantity,
            cargoUom: line.unitOfMeasure,
            cargoDescription: line.description,
            pickupLocation: line.pickupLocation ?? '',
            deliveryLocation: line.deliveryLocation ?? '',
          }}
          lookups={{ routeId: ROUTE, cargoUom: UOM, requiredCapacityUom: UOM }}
          hints={{
            plannedDepartureUtc: 'Your local time.',
            cargoQuantity: `Up to ${String(line.remainingQuantity)} ${line.unitOfMeasure} left on the job line.`,
          }}
          submitLabel="Create trip"
          pending={write.isPending}
          error={write.error}
          onCancel={() => onDone()}
          onSubmit={(body) =>
            write.mutate(
              { method: 'post', path: `${FLEET}/trips`, body },
              {
                onSuccess: (created) => {
                  const trip = created?.trip as { id?: string; tripNumber?: string } | undefined;
                  toast({ title: `Trip ${trip?.tripNumber ?? ''} created`.replace('  ', ' ') });
                  onDone(trip?.id);
                },
              },
            )
          }
        />
      ) : (
        <p className="text-body-s text-fg-muted">Choose the job and service line this trip carries out.</p>
      )}
    </div>
  );
}
