import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { ErrorNote } from '@/features/master-data/master-ui';
import { ActionDialog, d, type ActionSpec, type Row } from '@/features/ops-shared/ops-ui';
import { useNames } from '@/features/ops-shared/LineGrid';
import { EXCEPTION_TYPES, exceptionLabel, type ExceptionMapping } from './delta-api';
import { Panel, RowsTable, col, useCan } from './WhCommon';
import { CUSTOMER, UOM, WAREHOUSE, WH, useWhGet, useWhWrite, withQuery } from './wh-api';

const SERVICE = { resource: 'services', value: 'id' } as const;

/**
 * BE-178: which service is billed for each receiving exception type, optionally for one customer or
 * warehouse (PUT /masters/receiving-exception-mappings upserts by type + scope; needs master_manage).
 */
export function ExceptionMappingsPanel({
  warehouseId,
  customerId,
}: {
  warehouseId: string;
  customerId: string;
}) {
  const can = useCan();
  const write = useWhWrite();
  const [action, setAction] = useState<ActionSpec>();
  const services = useNames(SERVICE);
  const customers = useNames(CUSTOMER);
  const warehouses = useNames(WAREHOUSE);
  const q = useWhGet<ExceptionMapping[]>(
    withQuery(`${WH}/masters/receiving-exception-mappings`, {
      customerId: customerId || undefined,
      warehouseId: warehouseId || undefined,
    }),
    can('inbound_view'),
  );
  if (!can('inbound_view')) return null;
  const edit = (m?: ExceptionMapping): ActionSpec => ({
    title: m ? `Change mapping: ${exceptionLabel(m.exceptionType)}` : 'Map an exception to a service',
    description:
      'Leave customer and warehouse empty for the company-wide default. A charge is only created when someone confirms it on the receipt.',
    schema: 'UpsertReceivingExceptionMappingRequest',
    method: 'put',
    include: [
      'exceptionType',
      'serviceId',
      'customerId',
      'warehouseId',
      'uomCode',
      'isBillableByDefault',
      'isActive',
    ],
    required: ['exceptionType', 'serviceId'],
    options: { exceptionType: EXCEPTION_TYPES.map((t) => ({ value: t, label: exceptionLabel(t) })) },
    lookups: { serviceId: SERVICE, customerId: CUSTOMER, warehouseId: WAREHOUSE, uomCode: UOM },
    labels: { isBillableByDefault: 'Billable', isActive: 'Active' },
    initial: m
      ? (m as unknown as Row)
      : { customerId, warehouseId, isBillableByDefault: true, isActive: true },
    extra: { concurrencyStamp: m?.concurrencyStamp ?? null },
    path: `${WH}/masters/receiving-exception-mappings`,
    submitLabel: 'Save mapping',
    done: 'Mapping saved',
  });
  return (
    <Panel
      title="Receiving exception billing"
      action={
        can('master_manage') ? (
          <Button size="sm" variant="secondary" onClick={() => setAction(edit())}>
            New mapping
          </Button>
        ) : null
      }
    >
      {q.error ? <ErrorNote error={q.error} /> : null}
      <RowsTable
        caption="Receiving exception mappings"
        empty="No exception is mapped to a service yet"
        rows={(q.data ?? []) as unknown as Row[]}
        columns={[
          col('t', 'Exception', (r) => (
            <span className="font-medium">{exceptionLabel(r.exceptionType)}</span>
          )),
          col('s', 'Service', (r) => services[String(r.serviceId)] ?? 'Service'),
          col(
            'c',
            'Customer',
            (r) => (r.customerId ? (customers[String(r.customerId)] ?? '—') : 'All customers'),
            false,
          ),
          col(
            'w',
            'Warehouse',
            (r) => (r.warehouseId ? (warehouses[String(r.warehouseId)] ?? '—') : 'All warehouses'),
            false,
          ),
          col('u', 'Unit', (r) => d(r.uomCode), false),
          col('b', 'Billing', (r) =>
            !r.isActive ? (
              <Badge tone="neutral">Inactive</Badge>
            ) : r.isBillableByDefault ? (
              <Badge tone="success">Billable</Badge>
            ) : (
              <Badge tone="neutral">Not billable</Badge>
            ),
          ),
          col('x', '', (r) =>
            can('master_manage') ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setAction(edit(r as unknown as ExceptionMapping))}
              >
                Change
              </Button>
            ) : null,
          ),
        ]}
      />
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </Panel>
  );
}
