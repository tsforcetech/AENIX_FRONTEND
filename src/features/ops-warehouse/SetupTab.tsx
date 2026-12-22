import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { api } from '@/shared/api/http';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { SearchInput } from '@/shared/ui/SearchInput';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { RowActions } from '@/shared/ui/RowActions';
import { ErrorNote } from '@/features/master-data/master-ui';
import { ActionDialog, d, type ActionSpec, type Row } from '@/features/ops-shared/ops-ui';
import { useQuery } from '@tanstack/react-query';
import { Panel, QueryActionDialog, RowsTable, col, useCan, type QueryAction } from './WhCommon';
import { NewProductButton } from './WhForms';
import { ExceptionMappingsPanel } from './ExceptionMappings';
import type { Ctx } from './WarehousePage';
import {
  VENDOR,
  WH,
  useLocations,
  useWhGet,
  useWhWrite,
  whKey,
  whPath,
  withQuery,
  words,
  type Product,
} from './wh-api';

/** Warehouse setup (M049–M058, M085): profile, zones, locations, products, stock conditions, import mappings. */
export function SetupTab({ ctx }: { ctx: Ctx }) {
  const can = useCan();
  const write = useWhWrite();
  const [action, setAction] = useState<ActionSpec>();
  const [qa, setQa] = useState<QueryAction>();
  const [sku, setSku] = useState('');
  const wid = ctx.warehouseId;
  const facility = useQuery({
    queryKey: [...whKey, 'facility', wid],
    enabled: !!wid,
    retry: false,
    queryFn: ({ signal }) => api.get<Row>(`/api/v1/master/warehouses/${encodeURIComponent(wid)}`, { signal }),
  });
  const zones = useWhGet<Row[]>(`${WH}/masters/zones/${encodeURIComponent(wid)}`, !!wid);
  const locations = useLocations(wid);
  const products = useWhGet<Product[]>(
    withQuery(`${WH}/masters/products`, {
      customerId: ctx.customerId || undefined,
      skuSearch: sku.trim() || undefined,
    }),
    !!ctx.customerId,
  );
  const conditions = useWhGet<Row[]>(`${WH}/masters/stock-conditions`);
  const zoneName = Object.fromEntries((zones.data ?? []).map((z) => [String(z.id), String(z.name)]));
  const f = facility.data;
  return (
    <div className="space-y-5">
      {!wid ? (
        <StatusMessage
          kind="empty"
          title="Choose a warehouse above to see its profile, zones and locations"
        />
      ) : null}
      {wid && f ? (
        <Panel
          title={`Profile — ${d(f.name)}`}
          action={
            can('manage') ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setAction({
                    title: 'Edit warehouse profile',
                    schema: 'UpdateWarehouseProfileRequest',
                    include: [
                      'facilityOwnershipType',
                      'operatorType',
                      'operatorVendorId',
                      'operatorReference',
                      'addressLine',
                      'contactName',
                      'contactPhone',
                      'capacityValue',
                      'capacityUom',
                      'usableAreaSqm',
                      'requiresLocationTracking',
                    ],
                    required: ['facilityOwnershipType', 'operatorType'],
                    choices: { operatorType: ['Internal', 'Vendor'] },
                    lookups: { operatorVendorId: VENDOR, capacityUom: { resource: 'uoms', value: 'code' } },
                    initial: { ...f },
                    extra: { concurrencyStamp: f.concurrencyStamp },
                    check: (b) =>
                      b.operatorType === 'Vendor' && !b.operatorVendorId
                        ? 'Choose the operating vendor.'
                        : undefined,
                    method: 'put',
                    path: `${WH}/masters/warehouses/${encodeURIComponent(wid)}/profile`,
                    submitLabel: 'Save profile',
                    done: 'Profile saved',
                  })
                }
              >
                Edit profile
              </Button>
            ) : null
          }
        >
          <DescriptionList
            columns={3}
            items={[
              { label: 'Code', value: d(f.code) },
              { label: 'Ownership', value: words(f.facilityOwnershipType) },
              { label: 'Operated by', value: f.operatorType === 'Vendor' ? 'Warehouse vendor' : 'Our staff' },
              { label: 'Address', value: d(f.addressLine) },
              {
                label: 'Contact',
                value: `${d(f.contactName)} ${f.contactPhone ? `· ${String(f.contactPhone)}` : ''}`,
              },
              {
                label: 'Capacity',
                value: f.capacityValue ? `${String(f.capacityValue)} ${d(f.capacityUom)}` : '—',
              },
              {
                label: 'Location tracking',
                value: f.requiresLocationTracking ? 'Required on receipts' : 'Optional',
              },
            ]}
          />
        </Panel>
      ) : null}
      {facility.error ? <ErrorNote error={facility.error} /> : null}
      {wid ? (
        <Panel
          title="Zones"
          action={
            can('manage') ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setAction({
                    title: 'New zone',
                    schema: 'CreateWarehouseZoneRequest',
                    include: ['code', 'name', 'purpose', 'capacityValue', 'capacityUom'],
                    required: ['code', 'name'],
                    lookups: { capacityUom: { resource: 'uoms', value: 'code' } },
                    initial: { purpose: 'GeneralStorage' },
                    extra: { warehouseId: wid },
                    path: `${WH}/masters/zones`,
                    submitLabel: 'Create zone',
                    done: 'Zone created',
                  })
                }
              >
                New zone
              </Button>
            ) : null
          }
        >
          {zones.error ? <ErrorNote error={zones.error} /> : null}
          <RowsTable
            caption="Zones"
            empty="No zones"
            rows={zones.data ?? []}
            columns={[
              col('c', 'Code', (r) => <span className="font-medium">{d(r.code)}</span>),
              col('n', 'Name', (r) => d(r.name)),
              col('p', 'Purpose', (r) => words(r.purpose)),
              col(
                'cap',
                'Capacity',
                (r) => (r.capacityValue ? `${String(r.capacityValue)} ${d(r.capacityUom)}` : '—'),
                false,
              ),
              col('a', 'Status', (r) => (
                <Badge tone={r.isActive ? 'success' : 'neutral'}>{r.isActive ? 'Active' : 'Inactive'}</Badge>
              )),
            ]}
          />
        </Panel>
      ) : null}
      {wid ? (
        <Panel
          title="Locations (bins)"
          action={
            can('manage') ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setAction({
                    title: 'New location',
                    schema: 'CreateWarehouseLocationRequest',
                    include: [
                      'code',
                      'name',
                      'zoneId',
                      'parentLocationId',
                      'locationType',
                      'capacityValue',
                      'capacityUom',
                    ],
                    required: ['code', 'name'],
                    options: {
                      zoneId: (zones.data ?? [])
                        .filter((z) => z.isActive)
                        .map((z) => ({ value: String(z.id), label: `${d(z.code)} · ${d(z.name)}` })),
                      parentLocationId: (locations.data ?? [])
                        .filter((l) => l.isActive)
                        .map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` })),
                    },
                    lookups: { capacityUom: { resource: 'uoms', value: 'code' } },
                    initial: { locationType: 'Bin' },
                    extra: { warehouseId: wid, handlingRestrictionsJson: null },
                    path: `${WH}/masters/locations`,
                    submitLabel: 'Create location',
                    done: 'Location created',
                  })
                }
              >
                New location
              </Button>
            ) : null
          }
        >
          {locations.error ? <ErrorNote error={locations.error} /> : null}
          <RowsTable
            caption="Locations"
            empty="No locations"
            rows={(locations.data ?? []) as unknown as Row[]}
            columns={[
              col('c', 'Code', (r) => <span className="font-medium">{d(r.code)}</span>),
              col('n', 'Name', (r) => d(r.name)),
              col('z', 'Zone', (r) => (r.zoneId ? (zoneName[String(r.zoneId)] ?? '—') : '—')),
              col('t', 'Type', (r) => words(r.locationType), false),
              col('a', 'Status', (r) => (
                <Badge tone={r.isActive ? 'success' : 'neutral'}>{r.isActive ? 'Active' : 'Inactive'}</Badge>
              )),
              col('x', '', (r) =>
                r.isActive && can('manage') ? (
                  <RowActions
                    record={d(r.code)}
                    actions={[
                      {
                        kind: 'deactivate',
                        onClick: () =>
                          setQa({
                            title: `Deactivate ${d(r.code)}`,
                            description: 'A location that still holds stock cannot be deactivated.',
                            path: whPath('masters/locations', String(r.id), '/deactivate'),
                            query: { concurrencyStamp: String(r.concurrencyStamp) },
                            confirmLabel: 'Deactivate',
                            danger: true,
                            done: 'Location deactivated',
                          }),
                      },
                    ]}
                  />
                ) : null,
              ),
            ]}
          />
        </Panel>
      ) : null}
      <Panel
        title="Products (SKUs)"
        action={
          <span className="flex items-center gap-3">
            <Link to="/ops/warehouse/items" className="text-body-s font-medium text-brand hover:underline">
              Items and pack levels
            </Link>
            <NewProductButton customerId={ctx.customerId} />
          </span>
        }
      >
        {!ctx.customerId ? (
          <p className="text-body-s text-fg-muted">
            Choose a customer above — products belong to the customer who owns the stock.
          </p>
        ) : (
          <div className="space-y-3">
            <SearchInput
              value={sku}
              onChange={setSku}
              placeholder="SKU or description…"
              className="w-full sm:max-w-xs"
            />
            {products.error ? <ErrorNote error={products.error} /> : null}
            <RowsTable
              caption="Products"
              empty="No products for this customer"
              rows={(products.data ?? []) as unknown as Row[]}
              columns={[
                col('s', 'SKU', (r) => <span className="font-medium">{d(r.customerSku)}</span>),
                col('d', 'Description', (r) => d(r.description)),
                col('u', 'Unit', (r) => d(r.baseUomCode)),
                col(
                  't',
                  'Tracks',
                  (r) =>
                    [
                      r.trackBatch ? 'batch' : '',
                      r.trackExpiry ? 'expiry' : '',
                      r.trackSerial ? 'serial' : '',
                    ]
                      .filter(Boolean)
                      .join(', ') || '—',
                  false,
                ),
                col('b', 'Barcode', (r) => d(r.barcode), false),
              ]}
            />
          </div>
        )}
      </Panel>
      <Panel
        title="Stock conditions"
        action={
          can('import_mapping_manage') ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                setAction({
                  title: 'New import mapping',
                  description:
                    'How a customer or vendor spreadsheet maps onto our columns (SKU, Quantity, UOM, BatchLot, ExpiryDate …).',
                  schema: 'CreateImportMappingProfileRequest',
                  include: [
                    'code',
                    'name',
                    'documentType',
                    'fileFormat',
                    'headerRowIndex',
                    'columnMappingsJson',
                  ],
                  required: [
                    'code',
                    'name',
                    'documentType',
                    'fileFormat',
                    'headerRowIndex',
                    'columnMappingsJson',
                  ],
                  choices: {
                    documentType: ['ProductList', 'GRN', 'OutboundRequest', 'POD'],
                    fileFormat: ['XLSX', 'CSV', 'Grid'],
                  },
                  initial: { headerRowIndex: 1 },
                  extra: { partyType: null, partyId: null },
                  path: `${WH}/masters/import-mappings`,
                  submitLabel: 'Save mapping',
                  done: 'Import mapping saved',
                })
              }
            >
              New import mapping
            </Button>
          ) : null
        }
      >
        {conditions.error ? <ErrorNote error={conditions.error} /> : null}
        <RowsTable
          caption="Stock conditions"
          rows={conditions.data ?? []}
          columns={[
            col('c', 'Code', (r) => <span className="font-medium">{d(r.code)}</span>),
            col('n', 'Name', (r) => d(r.name)),
            col('r', 'Can be released', (r) => (r.isEligibleForRelease ? 'Yes' : 'No')),
            col('x', 'Restricted', (r) => (r.isRestricted ? <Badge tone="warning">Restricted</Badge> : '—')),
          ]}
        />
      </Panel>
      <ExceptionMappingsPanel warehouseId={ctx.warehouseId} customerId={ctx.customerId} />
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
      <QueryActionDialog action={qa} onClose={() => setQa(undefined)} />
    </div>
  );
}
