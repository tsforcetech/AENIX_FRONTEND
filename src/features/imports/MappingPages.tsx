import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from '@tanstack/react-router';
import { CheckCircle2, Copy, Plus, Power, Save, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Button, ButtonLink } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField, TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusBadge } from '@/shared/ui/Badge';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { StickyActionBar } from '@/shared/ui/shortcuts';
import { useToast } from '@/shared/ui/Toast';
import { formatDateTime } from '@/shared/utils/format';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { CUSTOMER, WAREHOUSE } from '@/features/ops-warehouse/wh-api';
import {
  PERM,
  choiceProblems,
  docLabel,
  fromRulesJson,
  importsApi,
  importsKey,
  profileCode,
  readImportFile,
  toRules,
  type ColumnChoice,
  type MappingProfile,
  type MappingValidation,
  type MappingVersion,
} from './imports-api';
import { ColumnMapper, Section, useCan, useCapabilities } from './imports-ui';
import { actionsColumn } from '@/shared/ui/RowActions';

const crumbs = (last?: string) => [
  { label: 'Data imports', to: '/imports' },
  { label: 'Mapping profiles', to: last ? '/imports/mappings' : undefined },
  ...(last ? [{ label: last }] : []),
];

/** Reads headings and sample rows from a sample file so a profile can be built by pointing, not typing. */
function SampleFile({ onRead }: { onRead: (headers: string[], samples: Record<string, string>[]) => void }) {
  const [problem, setProblem] = useState<string>();
  const m = useMutation({
    mutationFn: async (f: File) => {
      const payload = await readImportFile(f);
      return importsApi.inspect({ ...payload, sheetName: null, headerRowIndex: null });
    },
    onSuccess: (r) => {
      const s = r.sheets.find((x) => !x.isHidden) ?? r.sheets[0];
      if (s)
        onRead(
          s.headers.filter((h) => h && h.trim()),
          s.sampleRows,
        );
    },
  });
  return (
    <div className="space-y-2">
      <label className="flex flex-col gap-1 text-body-s">
        <span className="font-medium">Read the columns from a sample file</span>
        <input
          type="file"
          aria-label="Sample file"
          accept=".xlsx,.csv"
          className="text-body-s"
          onChange={(e) => {
            const f = e.target.files?.[0];
            setProblem(undefined);
            if (!f) return;
            if (!/\.(xlsx|csv)$/i.test(f.name)) return setProblem('Choose an Excel (.xlsx) or CSV file.');
            m.mutate(f);
          }}
        />
      </label>
      {m.isPending ? <p className="text-caption text-fg-muted">Reading…</p> : null}
      {problem ? (
        <p role="alert" className="text-body-s text-danger">
          {problem}
        </p>
      ) : null}
      {m.isError ? <ErrorNote error={m.error} /> : null}
    </div>
  );
}

/** /imports/mappings — saved ways of reading a customer's spreadsheet layout. */
export function MappingsPage() {
  const can = useCan();
  const navigate = useNavigate();
  const caps = useCapabilities();
  const [docType, setDocType] = useState('');
  const [status, setStatus] = useState('');
  const [deactivating, setDeactivating] = useState<MappingProfile>();
  const customers = useNames(CUSTOMER);
  const q = useQuery({
    queryKey: [...importsKey, 'mappings', docType || 'all', status || 'all'],
    retry: false,
    queryFn: ({ signal }) =>
      importsApi.listMappings({ documentType: docType || undefined, status: status || undefined }, signal),
  });
  const columns: Column<MappingProfile>[] = [
    {
      key: 'name',
      header: 'Profile',
      cell: (p) => (
        <div>
          <span className="font-medium">{p.name}</span>
          {p.description ? <span className="block text-caption text-fg-muted">{p.description}</span> : null}
        </div>
      ),
    },
    { key: 'type', header: 'For', cell: (p) => docLabel(p.documentType) },
    {
      key: 'party',
      header: 'Customer',
      hideOnMobile: true,
      cell: (p) => (p.partyId ? (customers[p.partyId] ?? '—') : 'Any customer'),
    },
    {
      key: 'ver',
      header: 'Version in use',
      cell: (p) => (p.activeVersionId ? `Version ${p.version}` : 'None yet'),
    },
    { key: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
    { key: 'at', header: 'Updated', hideOnMobile: true, cell: (p) => formatDateTime(p.updatedAtUtc) },
    actionsColumn<MappingProfile>(
      (p) => p.name,
      (p) => [
        { kind: 'open', to: '/imports/mappings/$profileId', params: { profileId: p.id } },
        // Same rule as the profile page's "Deactivate profile" (POST mappings/{id}/deactivate).
        p.status !== 'Deactivated' &&
          can(PERM.mappingsManage) && { kind: 'deactivate', onClick: () => setDeactivating(p) },
      ],
    ),
  ];
  return (
    <div>
      <PageHeader
        title="Mapping profiles"
        description="Save how a customer's spreadsheet columns map to import fields, so the next import is matched automatically."
        crumbs={crumbs()}
        actions={
          can(PERM.mappingsManage) ? (
            <ButtonLink to="/imports/mappings/new" icon={<Plus aria-hidden="true" />}>
              New mapping profile
            </ButtonLink>
          ) : null
        }
      />
      <Card>
        <div className="flex flex-wrap gap-3 px-5 pt-4">
          <SelectField
            label="Used for"
            className="w-56"
            value={docType}
            placeholder="All kinds"
            options={(caps.data?.supportedDocumentTypes ?? []).map((t) => ({ value: t, label: docLabel(t) }))}
            onChange={(e) => setDocType(e.target.value)}
          />
          <SelectField
            label="Status"
            className="w-48"
            value={status}
            placeholder="Any status"
            options={[
              { value: 'Active', label: 'Active' },
              { value: 'Draft', label: 'Draft' },
              { value: 'Deactivated', label: 'Deactivated' },
            ]}
            onChange={(e) => setStatus(e.target.value)}
          />
        </div>
        <DataTable
          caption="Mapping profiles"
          columns={columns}
          rows={q.data}
          rowKey={(p) => p.id}
          loading={q.isPending}
          error={q.error}
          onRetry={() => void q.refetch()}
          rowLabel={(p) => `Open profile ${p.name}`}
          onRowClick={(p) =>
            void navigate({ to: '/imports/mappings/$profileId', params: { profileId: p.id } })
          }
          emptyTitle="No mapping profiles yet"
          emptyDescription="Create one from a sample file, or tick “save this matching” during an import."
        />
      </Card>
      {deactivating ? (
        <DeactivateMappingDialog profile={deactivating} onClose={() => setDeactivating(undefined)} />
      ) : null}
    </div>
  );
}

/** POST /imports/mappings/{id}/deactivate from a list row — the profile page's confirmation, same wording. */
function DeactivateMappingDialog({ profile: p, onClose }: { profile: MappingProfile; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const deactivate = useMutation({
    mutationFn: () => importsApi.deactivateMapping(p.id, p.concurrencyStamp),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [...importsKey] });
      toast({ title: 'Profile deactivated' });
      onClose();
    },
  });
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={`Deactivate “${p.name}”?`}
      description="It will no longer be offered for new imports. Past imports keep the version they used."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Keep profile
          </Button>
          <Button variant="danger" busy={deactivate.isPending} onClick={() => deactivate.mutate()}>
            Deactivate
          </Button>
        </>
      }
    >
      {deactivate.isError ? (
        <ErrorNote error={deactivate.error} />
      ) : (
        <p className="text-body-s">This cannot be undone here.</p>
      )}
    </Dialog>
  );
}

/** /imports/mappings/new */
export function NewMappingPage() {
  const can = useCan();
  const navigate = useNavigate();
  const toast = useToast();
  const caps = useCapabilities();
  const [f, setF] = useState({
    name: '',
    description: '',
    documentType: '',
    customerId: '',
    warehouseId: '',
  });
  const [headers, setHeaders] = useState<string[]>([]);
  const [samples, setSamples] = useState<Record<string, string>[]>([]);
  const [choice, setChoice] = useState<ColumnChoice>({});
  const [transforms, setTransforms] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string>();
  const targets = caps.data?.supportedColumnsByDocumentType[f.documentType] ?? [];
  const required = caps.data?.requiredFieldsByDocumentType[f.documentType] ?? [];
  const m = useMutation({
    mutationFn: (activate: boolean) =>
      importsApi.createMapping({
        code: profileCode(f.name),
        name: f.name.trim(),
        documentType: f.documentType,
        fileFormat: 'XLSX',
        partyType: f.customerId ? 'Customer' : null,
        partyId: f.customerId || null,
        warehouseId: f.warehouseId || null,
        description: f.description.trim() || null,
        sheetName: null,
        headerRowIndex: 1,
        firstDataRowIndex: 2,
        columnMappings: toRules(choice, required, transforms),
        activateImmediately: activate,
      }),
    onSuccess: (d) => {
      toast({ title: `Profile “${d.profile.name}” saved` });
      void navigate({ to: '/imports/mappings/$profileId', params: { profileId: d.profile.id } });
    },
  });
  const save = (activate: boolean) => {
    setProblem(undefined);
    if (!f.name.trim()) return setProblem('Give the profile a name.');
    if (!f.documentType) return setProblem('Choose what the profile is for.');
    const p = choiceProblems(choice, required);
    if (activate && p.missing.length)
      return setProblem(`Match ${p.missing.length} required field(s) before activating, or save as a draft.`);
    if (p.duplicates.length) return setProblem('Each field can be chosen for one column only.');
    if (!Object.values(choice).some(Boolean)) return setProblem('Match at least one column.');
    m.mutate(activate);
  };
  if (!can(PERM.mappingsManage))
    return (
      <div>
        <PageHeader title="New mapping profile" crumbs={crumbs('New')} />
        <StatusMessage kind="denied" title="You cannot create mapping profiles" />
      </div>
    );
  return (
    <div className="space-y-6">
      <PageHeader title="New mapping profile" crumbs={crumbs('New')} />
      <Section title="About this profile">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Name"
            required
            value={f.name}
            onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))}
          />
          <SelectField
            label="Used for"
            required
            value={f.documentType}
            placeholder="Choose…"
            options={(caps.data?.supportedDocumentTypes ?? []).map((t) => ({ value: t, label: docLabel(t) }))}
            onChange={(e) => setF((x) => ({ ...x, documentType: e.target.value }))}
          />
          <LookupPick
            label="Only for this customer"
            spec={CUSTOMER}
            allLabel="Any customer"
            value={f.customerId}
            onChange={(v) => setF((x) => ({ ...x, customerId: v }))}
          />
          <LookupPick
            label="Only for this warehouse"
            spec={WAREHOUSE}
            allLabel="Any warehouse"
            value={f.warehouseId}
            onChange={(v) => setF((x) => ({ ...x, warehouseId: v }))}
          />
          <TextField
            label="Description (optional)"
            className="sm:col-span-2"
            value={f.description}
            onChange={(e) => setF((x) => ({ ...x, description: e.target.value }))}
          />
        </div>
      </Section>
      <Section title="Columns">
        {f.documentType ? (
          <div className="space-y-4">
            <SampleFile
              onRead={(h, s) => {
                setHeaders(h);
                setSamples(s);
                const next: ColumnChoice = {};
                for (const x of h) next[x] = choice[x] ?? '';
                setChoice(next);
              }}
            />
            <ColumnMapper
              headers={headers}
              samples={samples}
              targets={targets}
              required={required}
              choice={choice}
              onChoice={setChoice}
              transforms={transforms}
              onTransforms={setTransforms}
              transformOptions={caps.data?.transformationWhitelist}
              onAddHeader={(h) => setHeaders((x) => [...x, h])}
            />
          </div>
        ) : (
          <p className="text-body-s text-fg-muted">Choose what the profile is for first.</p>
        )}
      </Section>
      {problem ? (
        <p role="alert" className="text-body-s text-danger">
          {problem}
        </p>
      ) : null}
      {m.isError ? <ErrorNote error={m.error} /> : null}
      <StickyActionBar
        summary={
          <span className="text-body-s text-fg-muted">
            A draft can be changed; an active version is fixed.
          </span>
        }
      >
        <Button variant="secondary" onClick={() => void navigate({ to: '/imports/mappings' })}>
          Cancel
        </Button>
        <Button
          variant="secondary"
          icon={<Save aria-hidden="true" />}
          busy={m.isPending && !m.variables}
          onClick={() => save(false)}
        >
          Save as draft
        </Button>
        {can(PERM.mappingsActivate) ? (
          <Button
            icon={<CheckCircle2 aria-hidden="true" />}
            busy={m.isPending && m.variables}
            onClick={() => save(true)}
          >
            Save and activate
          </Button>
        ) : null}
      </StickyActionBar>
    </div>
  );
}

/** /imports/mappings/$profileId — versions, draft editing, check, activate, new draft, deactivate. */
export function MappingDetailPage() {
  const { profileId } = useParams({ strict: false }) as { profileId: string };
  const can = useCan();
  const qc = useQueryClient();
  const toast = useToast();
  const caps = useCapabilities();
  const customers = useNames(CUSTOMER);
  const warehouses = useNames(WAREHOUSE);
  const [versionId, setVersionId] = useState('');
  const q = useQuery({
    queryKey: [...importsKey, 'mapping', profileId],
    retry: false,
    queryFn: ({ signal }) => importsApi.mapping(profileId, signal),
  });
  if (q.isPending) return <StatusMessage kind="loading" title="Loading the profile…" />;
  if (q.isError)
    return (
      <div>
        <PageHeader title="Mapping profile" crumbs={crumbs('Profile')} />
        <ErrorNote error={q.error} />
      </div>
    );
  const { profile: p, versions } = q.data;
  const sorted = [...versions].sort((a, b) => b.versionNumber - a.versionNumber);
  const current =
    sorted.find((v) => v.id === versionId) ??
    sorted.find((v) => v.status === 'Draft') ??
    sorted.find((v) => v.id === p.activeVersionId) ??
    sorted[0];
  const refresh = () => qc.invalidateQueries({ queryKey: [...importsKey] });
  return (
    <div className="space-y-6">
      <PageHeader
        title={p.name}
        description={`${docLabel(p.documentType)} · ${p.partyId ? (customers[p.partyId] ?? 'one customer') : 'any customer'} · ${p.warehouseId ? (warehouses[p.warehouseId] ?? 'one warehouse') : 'any warehouse'}`}
        crumbs={crumbs(p.name)}
        meta={<StatusBadge status={p.status} />}
      />
      <Section title="Versions">
        <ul className="flex flex-wrap gap-2" aria-label="Versions">
          {sorted.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                aria-pressed={current?.id === v.id}
                onClick={() => setVersionId(v.id)}
                className={`rounded-full px-3 py-1.5 text-body-s ring-1 ring-inset ${
                  current?.id === v.id
                    ? 'bg-brand-subtle ring-brand/40'
                    : 'ring-border-subtle hover:bg-surface-muted'
                }`}
              >
                Version {v.versionNumber} · {v.status === 'Superseded' ? 'Replaced' : v.status}
              </button>
            </li>
          ))}
        </ul>
      </Section>
      {current ? (
        <VersionEditor
          key={current.id + current.concurrencyStamp}
          profile={p}
          version={current}
          targets={caps.data?.supportedColumnsByDocumentType[p.documentType] ?? []}
          required={caps.data?.requiredFieldsByDocumentType[p.documentType] ?? []}
          transformOptions={caps.data?.transformationWhitelist ?? []}
          editable={current.status === 'Draft' && p.status !== 'Deactivated' && can(PERM.mappingsManage)}
          onChanged={(msg, nextVersion) => {
            toast({ title: msg });
            if (nextVersion) setVersionId(nextVersion);
            void refresh();
          }}
        />
      ) : (
        <StatusMessage kind="empty" title="This profile has no versions" />
      )}
    </div>
  );
}

function VersionEditor({
  profile: p,
  version: v,
  targets,
  required,
  transformOptions,
  editable,
  onChanged,
}: {
  profile: MappingProfile;
  version: MappingVersion;
  targets: string[];
  required: string[];
  transformOptions: string[];
  editable: boolean;
  onChanged: (msg: string, nextVersion?: string) => void;
}) {
  const can = useCan();
  const init = fromRulesJson(v.columnMappingsJson);
  const [choice, setChoice] = useState<ColumnChoice>(init.choice);
  const [transforms, setTransforms] = useState(init.transforms);
  const [headers, setHeaders] = useState(Object.keys(init.choice));
  const [samples, setSamples] = useState<Record<string, string>[]>([]);
  const [check, setCheck] = useState<MappingValidation>();
  const [ask, setAsk] = useState<'activate' | 'deactivate'>();
  const dirty =
    JSON.stringify(toRules(choice, required, transforms)) !==
    JSON.stringify(toRules(init.choice, required, init.transforms));

  const save = useMutation({
    mutationFn: () =>
      importsApi.updateDraft(p.id, v.id, {
        concurrencyStamp: v.concurrencyStamp,
        name: null,
        description: null,
        sheetName: null,
        headerRowIndex: null,
        firstDataRowIndex: null,
        columnMappings: toRules(choice, required, transforms),
      }),
    onSuccess: () => onChanged('Draft saved'),
  });
  const validate = useMutation({
    mutationFn: () => importsApi.validateVersion(p.id, v.id),
    onSuccess: setCheck,
  });
  const activate = useMutation({
    mutationFn: () => importsApi.activateVersion(p.id, v.id, v.concurrencyStamp),
    onSuccess: () => {
      setAsk(undefined);
      onChanged(`Version ${v.versionNumber} is now in use`);
    },
  });
  const clone = useMutation({
    mutationFn: () => importsApi.cloneVersion(p.id, v.id, v.concurrencyStamp),
    onSuccess: (d) => {
      const newest = [...d.versions].sort((a, b) => b.versionNumber - a.versionNumber)[0];
      onChanged('New draft created', newest?.id);
    },
  });
  const deactivate = useMutation({
    mutationFn: () => importsApi.deactivateMapping(p.id, p.concurrencyStamp),
    onSuccess: () => {
      setAsk(undefined);
      onChanged('Profile deactivated');
    },
  });
  const anyError = save.error ?? validate.error ?? clone.error;

  return (
    <>
      <Section
        title={`Version ${v.versionNumber}`}
        actions={
          <span className="text-caption text-fg-muted">
            Created {formatDateTime(v.createdAtUtc)}
            {v.activatedAtUtc ? ` · in use since ${formatDateTime(v.activatedAtUtc)}` : ''}
          </span>
        }
      >
        {!editable ? (
          <p className="mb-4 text-body-s text-fg-muted">
            {v.status === 'Draft'
              ? 'You can view this draft but not change it.'
              : 'Versions that were used are fixed. Make a new draft from this version to change it.'}
          </p>
        ) : null}
        {editable ? (
          <div className="mb-4">
            <SampleFile
              onRead={(h, s) => {
                setHeaders((x) => [...new Set([...x, ...h])]);
                setSamples(s);
              }}
            />
          </div>
        ) : null}
        <ColumnMapper
          headers={headers}
          samples={samples}
          targets={targets}
          required={required}
          choice={choice}
          onChoice={setChoice}
          transforms={transforms}
          onTransforms={setTransforms}
          transformOptions={transformOptions}
          onAddHeader={editable ? (h) => setHeaders((x) => [...x, h]) : undefined}
          readOnly={!editable}
        />
        {check ? (
          <div role="status" className="mt-4">
            {check.isValid ? (
              <StatusMessage
                kind="empty"
                title="This mapping is ready to use"
                description={check.warnings.length ? check.warnings.join(' ') : undefined}
              />
            ) : (
              <StatusMessage
                kind="error"
                title="This mapping needs changes"
                description={
                  <ul className="list-disc pl-5">
                    {[...check.errors, ...check.warnings].map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                }
              />
            )}
          </div>
        ) : null}
        {anyError ? (
          <div className="mt-4">
            <ErrorNote error={anyError} />
          </div>
        ) : null}
      </Section>

      <StickyActionBar summary={<StatusBadge status={v.status === 'Superseded' ? 'Replaced' : v.status} />}>
        {p.status !== 'Deactivated' && can(PERM.mappingsManage) ? (
          <Button
            variant="secondary"
            icon={<Power aria-hidden="true" />}
            onClick={() => setAsk('deactivate')}
          >
            Deactivate profile
          </Button>
        ) : null}
        {p.status !== 'Deactivated' && v.status !== 'Draft' && can(PERM.mappingsManage) ? (
          <Button
            variant="secondary"
            icon={<Copy aria-hidden="true" />}
            busy={clone.isPending}
            onClick={() => clone.mutate()}
          >
            New draft from this version
          </Button>
        ) : null}
        <Button
          variant="secondary"
          icon={<ShieldCheck aria-hidden="true" />}
          busy={validate.isPending}
          disabled={dirty}
          title={dirty ? 'Save the draft first' : undefined}
          onClick={() => validate.mutate()}
        >
          Check mapping
        </Button>
        {editable ? (
          <Button
            icon={<Save aria-hidden="true" />}
            busy={save.isPending}
            disabled={!dirty}
            onClick={() => save.mutate()}
          >
            Save draft
          </Button>
        ) : null}
        {v.status === 'Draft' && p.status !== 'Deactivated' && can(PERM.mappingsActivate) ? (
          <Button
            icon={<CheckCircle2 aria-hidden="true" />}
            disabled={dirty}
            onClick={() => setAsk('activate')}
          >
            Activate
          </Button>
        ) : null}
      </StickyActionBar>

      <Dialog
        open={ask === 'activate'}
        onClose={() => setAsk(undefined)}
        size="sm"
        title={`Use version ${v.versionNumber} from now on?`}
        description="New imports with this profile will read columns this way. The version can no longer be changed; the version in use now is replaced."
        footer={
          <>
            <Button variant="secondary" onClick={() => setAsk(undefined)}>
              Not yet
            </Button>
            <Button busy={activate.isPending} onClick={() => activate.mutate()}>
              Activate
            </Button>
          </>
        }
      >
        {activate.isError ? (
          <ErrorNote error={activate.error} />
        ) : (
          <p className="text-body-s">The mapping is checked again before it is activated.</p>
        )}
      </Dialog>
      <Dialog
        open={ask === 'deactivate'}
        onClose={() => setAsk(undefined)}
        size="sm"
        title={`Deactivate “${p.name}”?`}
        description="It will no longer be offered for new imports. Past imports keep the version they used."
        footer={
          <>
            <Button variant="secondary" onClick={() => setAsk(undefined)}>
              Keep profile
            </Button>
            <Button variant="danger" busy={deactivate.isPending} onClick={() => deactivate.mutate()}>
              Deactivate
            </Button>
          </>
        }
      >
        {deactivate.isError ? (
          <ErrorNote error={deactivate.error} />
        ) : (
          <p className="text-body-s">This cannot be undone here.</p>
        )}
      </Dialog>
    </>
  );
}
