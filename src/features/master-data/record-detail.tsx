import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import {
  contractFields,
  humanize,
  initialValues,
  toRequestBody,
  validate,
  type FormValues,
} from '@/shared/contract/schema';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge, StatusBadge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import type { MasterRow } from './master-api';
import { ConflictNote, ErrorNote, FieldInput, LookupCell, display, isConflict } from './master-ui';
import { masterResource, type LookupSpec, type MasterResource } from './registry';

/**
 * Detail views with child records (FE-INT-02-B). Source (backend 6b001de):
 *   Customers/vendors  GET /{id} → CustomerDto/VendorDto (contacts, addresses)
 *                      POST /{id}/contacts, /{id}/addresses (CreatePartyContactRequest/AddressRequest)
 *                      DELETE /{id}/contacts/{cid}?concurrencyStamp=<party stamp>  (MasterEndpoints.cs M1203)
 *                      DELETE /{id}/addresses/{aid}?concurrencyStamp=<party stamp> (M1318)
 *   Services           GET /{id}, GET /{id}/readiness (M2029), /services/{id}/documents (E737–E790)
 *   Service packages   GET /{id} → {package, components}; /versions; /expand; PUT (E446–E590)
 * The party stamp changes on every child change, so the detail is reloaded after each write.
 */

type Row = Record<string, unknown>;
const COUNTRY: LookupSpec = { resource: 'countries', value: 'isoAlpha2' };
const detailKey = (r: MasterResource, id: string) => ['master', r.key, 'detail', id] as const;

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-body font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function fieldsList(row: Row, names: string[]) {
  return names.filter((n) => n in row).map((n) => ({ label: humanize(n), value: display(row[n]) }));
}

/** Small contract-driven form used for child records. */
function ContractForm({
  schema,
  exclude = [],
  lookups,
  choices,
  initial,
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  schema: string;
  exclude?: string[];
  lookups?: Record<string, LookupSpec>;
  choices?: Record<string, readonly string[]>;
  initial?: Row;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  onSubmit: (body: Record<string, unknown>) => void;
  onCancel: () => void;
}) {
  const fields = contractFields(schema).filter(
    (f) => f.name !== 'concurrencyStamp' && !exclude.includes(f.name),
  );
  const [v, setV] = useState<FormValues>(() => initialValues(fields, initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form
      noValidate
      className="space-y-3 rounded-md border border-border-subtle p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const errs = validate(fields, v);
        setErrors(errs);
        if (Object.keys(errs).length) return;
        onSubmit(toRequestBody(fields, v));
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => (
          <FieldInput
            key={f.name}
            r={{ lookups, choices }}
            f={f}
            value={v[f.name] ?? ''}
            error={errors[f.name]}
            onChange={(val) => setV((p) => ({ ...p, [f.name]: val }))}
          />
        ))}
      </div>
      {isConflict(error) ? <ConflictNote /> : error ? <ErrorNote error={error} /> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" busy={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

export function RecordDetail({ r, row, canEdit }: { r: MasterResource; row: MasterRow; canEdit: boolean }) {
  if (r.detail === 'party') return <PartyDetail r={r} id={String(row.id)} />;
  if (r.detail === 'service') return <ServiceDetail r={r} id={String(row.id)} canEdit={canEdit} />;
  if (r.detail === 'package') return <PackageDetail r={r} id={String(row.id)} />;
  return null;
}

// ------------------------------------------------------------------ customers / vendors

function PartyDetail({ r, id }: { r: MasterResource; id: string }) {
  const { principal } = useSession();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({
    queryKey: detailKey(r, id),
    queryFn: ({ signal }) => api.get<Row>(`${r.path}/${encodeURIComponent(id)}`, { signal }),
  });
  const [adding, setAdding] = useState<'contacts' | 'addresses'>();
  const [removing, setRemoving] = useState<{ kind: 'contacts' | 'addresses'; id: string; label: string }>();
  const refresh = () => qc.invalidateQueries({ queryKey: ['master'] });
  const add = useMutation({
    mutationFn: (v: { kind: 'contacts' | 'addresses'; body: Record<string, unknown> }) =>
      api.post(`${r.path}/${encodeURIComponent(id)}/${v.kind}`, v.body),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (v: { kind: 'contacts' | 'addresses'; childId: string; stamp: string }) =>
      api.delete(
        `${r.path}/${encodeURIComponent(id)}/${v.kind}/${encodeURIComponent(v.childId)}?concurrencyStamp=${encodeURIComponent(v.stamp)}`,
      ),
    onSettled: refresh,
  });
  if (q.error) return <ErrorNote error={q.error} />;
  if (!q.data) return <StatusMessage kind="loading" title="Loading…" />;
  const p = q.data;
  const active = String(p.status ?? 'Active').toLowerCase() === 'active';
  const canManage = hasPermission(principal, r.manage) && active;
  const contacts = ((p.contacts as Row[] | undefined) ?? []).filter((c) => c.status !== 'Inactive');
  const addresses = ((p.addresses as Row[] | undefined) ?? []).filter((a) => a.status !== 'Inactive');
  const removeBtn = (kind: 'contacts' | 'addresses', c: Row, label: string) =>
    canManage ? (
      <Button
        size="sm"
        variant="secondary"
        aria-label={`Remove ${label}`}
        onClick={() => setRemoving({ kind, id: String(c.id), label })}
      >
        Remove
      </Button>
    ) : null;
  const contactCols: Column<Row>[] = [
    { key: 'fullName', header: 'Name', cell: (c) => display(c.fullName) },
    { key: 'jobTitle', header: 'Job title', cell: (c) => display(c.jobTitle), hideOnMobile: true },
    { key: 'email', header: 'Email', cell: (c) => display(c.email) },
    { key: 'phone', header: 'Phone', cell: (c) => display(c.phone), hideOnMobile: true },
    {
      key: 'primary',
      header: 'Primary',
      cell: (c) => (c.isPrimary ? <Badge tone="success">Primary</Badge> : '—'),
    },
    {
      key: 'act',
      header: <span className="sr-only">Actions</span>,
      cell: (c) => removeBtn('contacts', c, String(c.fullName)),
    },
  ];
  const addressCols: Column<Row>[] = [
    { key: 'addressType', header: 'Type', cell: (a) => display(a.addressType) },
    {
      key: 'line',
      header: 'Address',
      cell: (a) =>
        [a.addressLine1, a.addressLine2, a.city, a.state, a.countryCode, a.postalCode]
          .filter((x) => x != null && x !== '')
          .join(', '),
    },
    {
      key: 'default',
      header: 'Default',
      cell: (a) => (a.isDefault ? <Badge tone="success">Default</Badge> : '—'),
    },
    {
      key: 'act',
      header: <span className="sr-only">Actions</span>,
      cell: (a) => removeBtn('addresses', a, `${String(a.addressType)} address ${String(a.addressLine1)}`),
    },
  ];
  return (
    <div className="space-y-6">
      <DescriptionList
        items={fieldsList(p, [
          'code',
          'name',
          'categoryCode',
          'industry',
          'countryCode',
          'city',
          'trnMasked',
          'rating',
          'paymentTermsDays',
          'creditDays',
          'creditLimit',
          'status',
        ])}
      />
      {!active ? (
        <StatusMessage
          kind="empty"
          title="This record is inactive"
          description="Contacts and addresses cannot be changed."
        />
      ) : null}
      {removing ? (
        <div className="space-y-2 rounded-md border border-border-subtle p-4">
          <p>Remove {removing.label}? It stays in the history but is no longer used.</p>
          {isConflict(remove.error) ? (
            <ConflictNote />
          ) : remove.error ? (
            <ErrorNote error={remove.error} />
          ) : null}
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setRemoving(undefined)}>
              Cancel
            </Button>
            <Button
              size="sm"
              busy={remove.isPending}
              onClick={() =>
                remove.mutate(
                  { kind: removing.kind, childId: removing.id, stamp: String(p.concurrencyStamp) },
                  {
                    onSuccess: () => {
                      toast({ title: `${removing.label} removed` });
                      setRemoving(undefined);
                    },
                  },
                )
              }
            >
              Confirm removal
            </Button>
          </div>
        </div>
      ) : null}
      <Section
        title="Contacts"
        action={
          canManage && adding !== 'contacts' ? (
            <Button
              size="sm"
              variant="secondary"
              icon={<Plus aria-hidden="true" />}
              onClick={() => setAdding('contacts')}
            >
              Add contact
            </Button>
          ) : null
        }
      >
        {adding === 'contacts' ? (
          <ContractForm
            schema="CreatePartyContactRequest"
            submitLabel="Add contact"
            pending={add.isPending}
            error={add.error}
            onCancel={() => setAdding(undefined)}
            onSubmit={(body) =>
              add.mutate(
                { kind: 'contacts', body },
                {
                  onSuccess: () => {
                    toast({ title: 'Contact added' });
                    setAdding(undefined);
                  },
                },
              )
            }
          />
        ) : null}
        <DataTable
          caption="Contacts"
          columns={contactCols}
          rows={contacts}
          rowKey={(c) => String(c.id)}
          emptyTitle="No contacts"
        />
      </Section>
      <Section
        title="Addresses"
        action={
          canManage && adding !== 'addresses' ? (
            <Button
              size="sm"
              variant="secondary"
              icon={<Plus aria-hidden="true" />}
              onClick={() => setAdding('addresses')}
            >
              Add address
            </Button>
          ) : null
        }
      >
        {adding === 'addresses' ? (
          <ContractForm
            schema="CreatePartyAddressRequest"
            lookups={{ countryCode: COUNTRY }}
            submitLabel="Add address"
            pending={add.isPending}
            error={add.error}
            onCancel={() => setAdding(undefined)}
            onSubmit={(body) =>
              add.mutate(
                { kind: 'addresses', body },
                {
                  onSuccess: () => {
                    toast({ title: 'Address added' });
                    setAdding(undefined);
                  },
                },
              )
            }
          />
        ) : null}
        <DataTable
          caption="Addresses"
          columns={addressCols}
          rows={addresses}
          rowKey={(a) => String(a.id)}
          emptyTitle="No addresses"
        />
      </Section>
    </div>
  );
}

// ------------------------------------------------------------------ services

interface Readiness {
  readinessStatus: string;
  isReady: boolean;
  missingOrInvalidFields: string[];
  checkedAtUtc: string;
}

function ServiceDetail({ r, id, canEdit }: { r: MasterResource; id: string; canEdit: boolean }) {
  const { principal } = useSession();
  const qc = useQueryClient();
  const toast = useToast();
  const base = `${r.path}/${encodeURIComponent(id)}`;
  const q = useQuery({
    queryKey: detailKey(r, id),
    queryFn: ({ signal }) => api.get<Row>(base, { signal }),
  });
  const readiness = useQuery({
    queryKey: [...detailKey(r, id), 'readiness'],
    queryFn: ({ signal }) => api.get<Readiness>(`${base}/readiness`, { signal }),
  });
  const docsPath = `/api/v1/master/services/${encodeURIComponent(id)}/documents`;
  const docs = useQuery({
    queryKey: [...detailKey(r, id), 'documents'],
    queryFn: ({ signal }) => api.get<Row[]>(docsPath, { signal }),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['master'] });
  const [adding, setAdding] = useState(false);
  const [editingDoc, setEditingDoc] = useState<Row>();
  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post(docsPath, body),
    onSettled: refresh,
  });
  const update = useMutation({
    mutationFn: (v: { docId: string; body: Record<string, unknown> }) =>
      api.put(`${docsPath}/${encodeURIComponent(v.docId)}`, v.body),
    onSettled: refresh,
  });
  const lifecycle = useMutation({
    mutationFn: (v: { docId: string; action: 'activate' | 'deactivate'; stamp: string }) =>
      api.post(`${docsPath}/${encodeURIComponent(v.docId)}/${v.action}`, {
        concurrencyStamp: v.stamp,
        reason: null,
      }),
    onSettled: refresh,
  });
  const canManage = hasPermission(principal, r.manage);
  const docTypes: LookupSpec = { resource: 'document-types', value: 'id' };
  if (q.error) return <ErrorNote error={q.error} />;
  if (!q.data) return <StatusMessage kind="loading" title="Loading…" />;
  const s = q.data;
  const costVisible = !r.costFields || hasPermission(principal, r.costFields.permission);
  const docCols: Column<Row>[] = [
    {
      key: 'doc',
      header: 'Document',
      cell: (d) =>
        d.documentCode || d.documentName ? (
          [d.documentCode, d.documentName].filter(Boolean).join(' · ')
        ) : (
          <LookupCell
            r={{ lookups: { documentTypeId: docTypes } }}
            field="documentTypeId"
            value={d.documentTypeId}
          />
        ),
    },
    { key: 'req', header: 'Required', cell: (d) => display(d.isRequired) },
    { key: 'stage', header: 'Stage', cell: (d) => display(d.applicableStage) },
    { key: 'by', header: 'Provided by', cell: (d) => display(d.providedBy), hideOnMobile: true },
    { key: 'mult', header: 'Multiplicity', cell: (d) => display(d.multiplicity), hideOnMobile: true },
    {
      key: 'st',
      header: 'Status',
      cell: (d) => <StatusBadge status={d.isActive === false ? 'Inactive' : 'Active'} />,
    },
    {
      key: 'act',
      header: <span className="sr-only">Actions</span>,
      cell: (d) => {
        if (!canManage) return null;
        const label = String(d.documentCode ?? d.documentName ?? 'document');
        const action = d.isActive === false ? 'activate' : 'deactivate';
        return (
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="secondary"
              aria-label={`Edit mapping ${label}`}
              onClick={() => setEditingDoc(d)}
            >
              Edit
            </Button>
            <Button
              size="sm"
              variant="secondary"
              aria-label={`${action === 'activate' ? 'Activate' : 'Deactivate'} mapping ${label}`}
              busy={lifecycle.isPending && lifecycle.variables?.docId === d.id}
              onClick={() =>
                lifecycle.mutate(
                  { docId: String(d.id), action, stamp: String(d.concurrencyStamp) },
                  { onSuccess: () => toast({ title: `Mapping ${label} ${action}d` }) },
                )
              }
            >
              {action === 'activate' ? 'Activate' : 'Deactivate'}
            </Button>
          </div>
        );
      },
    },
  ];
  return (
    <div className="space-y-6">
      <DescriptionList
        items={fieldsList(s, [
          'code',
          'name',
          'description',
          'serviceTypeCode',
          'transportMode',
          'uomCode',
          'currencyCode',
          'standardSellingPrice',
          'minimumCharge',
          'taxInclusive',
          'permittedCostOverride',
          'permittedPriceOverride',
          'postingProfileCode',
          ...(costVisible
            ? ['standardCost', 'internalCostProfileCode', 'estimatedProfit', 'estimatedMarginPercent']
            : []),
          'status',
        ])}
      />
      {!costVisible ? (
        <p className="text-caption text-fg-muted">Cost figures are hidden for your account.</p>
      ) : null}
      {canManage && !canEdit && r.update ? (
        <p className="text-caption text-fg-muted">
          Editing this service needs cost rights, because saving would clear the hidden cost fields.
        </p>
      ) : null}
      <Section title="Readiness">
        {readiness.error ? (
          <ErrorNote error={readiness.error} />
        ) : !readiness.data ? (
          <StatusMessage kind="loading" title="Checking readiness…" />
        ) : (
          <div className="space-y-1">
            <Badge tone={readiness.data.isReady ? 'success' : 'warning'}>
              {readiness.data.readinessStatus}
            </Badge>
            {readiness.data.missingOrInvalidFields.length ? (
              <p className="text-body-s">
                Missing or invalid: {readiness.data.missingOrInvalidFields.map(humanize).join(', ')}
              </p>
            ) : null}
          </div>
        )}
      </Section>
      <Section
        title="Required documents (M073)"
        action={
          canManage && !adding ? (
            <Button
              size="sm"
              variant="secondary"
              icon={<Plus aria-hidden="true" />}
              onClick={() => setAdding(true)}
            >
              Add document
            </Button>
          ) : null
        }
      >
        {adding ? (
          <ContractForm
            schema="CreateServiceDocumentMappingRequest"
            lookups={{ documentTypeId: docTypes }}
            submitLabel="Add document"
            pending={create.isPending}
            error={create.error}
            onCancel={() => setAdding(false)}
            onSubmit={(body) =>
              create.mutate(body, {
                onSuccess: () => {
                  toast({ title: 'Document mapping added' });
                  setAdding(false);
                },
              })
            }
          />
        ) : null}
        {editingDoc ? (
          <ContractForm
            key={String(editingDoc.id)}
            schema="UpdateServiceDocumentMappingRequest"
            initial={editingDoc}
            submitLabel="Save mapping"
            pending={update.isPending}
            error={update.error}
            onCancel={() => setEditingDoc(undefined)}
            onSubmit={(body) =>
              update.mutate(
                {
                  docId: String(editingDoc.id),
                  body: { ...body, concurrencyStamp: editingDoc.concurrencyStamp },
                },
                {
                  onSuccess: () => {
                    toast({ title: 'Document mapping saved' });
                    setEditingDoc(undefined);
                  },
                },
              )
            }
          />
        ) : null}
        {lifecycle.error ? (
          isConflict(lifecycle.error) ? (
            <ConflictNote />
          ) : (
            <ErrorNote error={lifecycle.error} />
          )
        ) : null}
        {docs.error ? (
          <ErrorNote error={docs.error} />
        ) : (
          <DataTable
            caption="Required documents"
            columns={docCols}
            rows={docs.data}
            loading={docs.isPending}
            rowKey={(d) => String(d.id)}
            emptyTitle="No documents mapped"
          />
        )}
      </Section>
    </div>
  );
}

// ------------------------------------------------------------------ service packages

interface PackageDto {
  package: Row & { id: string; concurrencyStamp: string; status?: string };
  components: Row[];
}

const PACKAGE_LOOKUPS: Record<string, LookupSpec> = {
  currencyCode: { resource: 'currencies', value: 'isoCode' },
  categoryId: { resource: 'service-categories', value: 'id' },
};
const COMPONENT_LOOKUPS: Record<string, LookupSpec> = {
  serviceId: { resource: 'services', value: 'id' },
  uomCode: { resource: 'uoms', value: 'code' },
  executionMethodId: { resource: 'execution-methods', value: 'id' },
};

function PackageDetail({ r, id }: { r: MasterResource; id: string }) {
  const { principal } = useSession();
  const base = `${r.path}/${encodeURIComponent(id)}`;
  const q = useQuery({
    queryKey: detailKey(r, id),
    queryFn: ({ signal }) => api.get<PackageDto>(base, { signal }),
  });
  const versions = useQuery({
    queryKey: [...detailKey(r, id), 'versions'],
    queryFn: ({ signal }) => api.get<Row[]>(`${base}/versions`, { signal }),
  });
  const [showExpand, setShowExpand] = useState(false);
  const expand = useQuery({
    queryKey: [...detailKey(r, id), 'expand'],
    enabled: showExpand,
    queryFn: ({ signal }) => api.get<Row[]>(`${base}/expand`, { signal }),
  });
  const [editing, setEditing] = useState(false);
  if (q.error) return <ErrorNote error={q.error} />;
  if (!q.data) return <StatusMessage kind="loading" title="Loading…" />;
  const { package: pkg, components } = q.data;
  const active = String(pkg.status ?? 'Active').toLowerCase() === 'active';
  const canManage = hasPermission(principal, r.manage) && active;
  if (editing) return <PackageForm pkg={q.data} onDone={() => setEditing(false)} />;
  const compCols: Column<Row>[] = [
    {
      key: 'svc',
      header: 'Service',
      cell: (c) => [c.serviceCode, c.serviceName].filter(Boolean).join(' · ') || display(c.serviceId),
    },
    { key: 'qty', header: 'Quantity', cell: (c) => display(c.defaultQuantity), align: 'right' },
    { key: 'uom', header: 'UOM', cell: (c) => display(c.uomCode) },
    { key: 'req', header: 'Required', cell: (c) => display(c.isRequired) },
    { key: 'rem', header: 'Remarks', cell: (c) => display(c.remarks), hideOnMobile: true },
  ];
  const verCols: Column<Row>[] = [
    { key: 'v', header: 'Version', cell: (v) => display(v.version) },
    { key: 'pm', header: 'Pricing', cell: (v) => display(v.pricingMode) },
    { key: 'fp', header: 'Fixed price', cell: (v) => display(v.fixedPrice), align: 'right' },
    { key: 'rr', header: 'Reason', cell: (v) => display(v.revisionReason), hideOnMobile: true },
    { key: 'at', header: 'Created', cell: (v) => display(v.createdAtUtc) },
  ];
  const expCols: Column<Row>[] = [
    { key: 'svc', header: 'Service', cell: (l) => `${display(l.serviceCode)} · ${display(l.serviceName)}` },
    { key: 'qty', header: 'Quantity', cell: (l) => display(l.quantity), align: 'right' },
    { key: 'uom', header: 'UOM', cell: (l) => display(l.uomCode) },
    { key: 'sell', header: 'Unit price', cell: (l) => display(l.unitSellingPrice), align: 'right' },
    { key: 'cost', header: 'Unit cost', cell: (l) => display(l.unitCostEstimate), align: 'right' },
  ];
  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        {canManage ? (
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            Edit package
          </Button>
        ) : null}
      </div>
      <DescriptionList
        items={fieldsList(pkg, [
          'code',
          'name',
          'version',
          'currencyCode',
          'pricingMode',
          'fixedPrice',
          'validFrom',
          'validTo',
          'status',
        ])}
      />
      <Section title="Components">
        <DataTable
          caption="Components"
          columns={compCols}
          rows={components}
          rowKey={(c) => String(c.id ?? c.componentKey)}
          emptyTitle="No components"
        />
      </Section>
      <Section title="Versions">
        {versions.error ? (
          <ErrorNote error={versions.error} />
        ) : (
          <DataTable
            caption="Versions"
            columns={verCols}
            rows={versions.data}
            loading={versions.isPending}
            rowKey={(v) => String(v.id)}
            emptyTitle="No versions"
          />
        )}
      </Section>
      <Section
        title="Expanded lines"
        action={
          !showExpand ? (
            <Button size="sm" variant="secondary" onClick={() => setShowExpand(true)}>
              Show expanded lines
            </Button>
          ) : null
        }
      >
        {showExpand ? (
          expand.error ? (
            <ErrorNote error={expand.error} />
          ) : (
            <DataTable
              caption="Expanded lines"
              columns={expCols}
              rows={expand.data}
              loading={expand.isPending}
              rowKey={(l) => String(l.componentKey)}
              emptyTitle="No lines"
            />
          )
        ) : (
          <p className="text-caption text-fg-muted">
            Shows each service with its current price. Costs appear only with cost rights.
          </p>
        )}
      </Section>
    </div>
  );
}

/** Create or revise a service package (components editor). PUT creates a new version. */
export function PackageForm({ pkg, onDone }: { pkg?: PackageDto; onDone: () => void }) {
  const r = masterResource('service-packages')!;
  const qc = useQueryClient();
  const toast = useToast();
  const schema = pkg ? 'UpdateServicePackageRequest' : 'CreateServicePackageRequest';
  const fields = contractFields(schema).filter(
    (f) => f.name !== 'concurrencyStamp' && f.name !== 'components',
  );
  const compFields = contractFields('ServicePackageComponentInput');
  const [v, setV] = useState<FormValues>(() => initialValues(fields, pkg?.package));
  const [comps, setComps] = useState<FormValues[]>(() =>
    pkg?.components.length
      ? pkg.components.map((c) => initialValues(compFields, c))
      : [initialValues(compFields)],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [compErrors, setCompErrors] = useState<Record<string, string>[]>([]);
  const [formError, setFormError] = useState<string>();
  const m = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      pkg ? api.put(`${r.path}/${encodeURIComponent(pkg.package.id)}`, body) : api.post(r.path, body),
    onSettled: () => qc.invalidateQueries({ queryKey: ['master'] }),
  });
  const choices = { pricingMode: ['SumOfComponents', 'FixedPackagePrice'] as const };
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (m.isPending) return;
        const errs = validate(fields, v);
        const cerrs = comps.map((c) => validate(compFields, c));
        let fe: string | undefined;
        if (!comps.length) fe = 'Add at least one service.';
        const ids = comps.map((c) => c.serviceId).filter(Boolean);
        if (new Set(ids).size !== ids.length) fe = 'Each service can appear only once.';
        setErrors(errs);
        setCompErrors(cerrs);
        setFormError(fe);
        if (fe || Object.keys(errs).length || cerrs.some((c) => Object.keys(c).length)) return;
        const body = toRequestBody(fields, v, {
          components: comps.map((c) => toRequestBody(compFields, c)),
          ...(pkg ? { concurrencyStamp: pkg.package.concurrencyStamp } : {}),
        });
        m.mutate(body, {
          onSuccess: () => {
            toast({ title: pkg ? 'Package saved as a new version' : 'Package created' });
            onDone();
          },
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((f) => (
          <FieldInput
            key={f.name}
            r={{ lookups: PACKAGE_LOOKUPS, choices }}
            f={f}
            value={v[f.name] ?? ''}
            error={errors[f.name]}
            onChange={(val) => setV((p) => ({ ...p, [f.name]: val }))}
          />
        ))}
      </div>
      <fieldset className="space-y-3">
        <legend className="mb-2 font-semibold">Components</legend>
        {comps.map((c, i) => (
          <div key={i} className="space-y-3 rounded-md border border-border-subtle p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              {compFields.map((f) => (
                <FieldInput
                  key={f.name}
                  r={{ lookups: COMPONENT_LOOKUPS }}
                  f={f}
                  value={c[f.name] ?? ''}
                  error={compErrors[i]?.[f.name]}
                  onChange={(val) =>
                    setComps((all) => all.map((x, j) => (j === i ? { ...x, [f.name]: val } : x)))
                  }
                />
              ))}
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                aria-label={`Remove component ${i + 1}`}
                onClick={() => setComps((all) => all.filter((_, j) => j !== i))}
              >
                Remove
              </Button>
            </div>
          </div>
        ))}
        <Button
          type="button"
          size="sm"
          variant="secondary"
          icon={<Plus aria-hidden="true" />}
          onClick={() => setComps((all) => [...all, initialValues(compFields)])}
        >
          Add component
        </Button>
      </fieldset>
      {formError ? <StatusMessage kind="error" title={formError} /> : null}
      {isConflict(m.error) ? <ConflictNote /> : m.error ? <ErrorNote error={m.error} /> : null}
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" busy={m.isPending}>
          {pkg ? 'Save new version' : 'Create'}
        </Button>
      </div>
    </form>
  );
}
