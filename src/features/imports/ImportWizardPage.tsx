import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import clsx from 'clsx';
import { ArrowLeft, ArrowRight, FileSpreadsheet, FileUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '@/shared/api/http';
import { Button } from '@/shared/ui/Button';
import { SelectField, TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { StickyActionBar } from '@/shared/ui/shortcuts';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { CUSTOMER, VENDOR, WAREHOUSE, WH } from '@/features/ops-warehouse/wh-api';
import { formatNumber } from '@/shared/utils/format';
import {
  DOC_TYPES,
  PERM,
  autoMatch,
  choiceProblems,
  docLabel,
  fileHint,
  importsApi,
  importsKey,
  newKey,
  profileCode,
  readImportFile,
  toColumnMappings,
  toRules,
  type ColumnChoice,
  type FilePayload,
  type Inspection,
} from './imports-api';
import { ColumnMapper, Section, Stepper, useCan, useCapabilities } from './imports-ui';

/** Document types whose batch carries a vendor (GRN optional; vendor statements required, BE-182/185). */
const VENDOR_TYPES: ReadonlySet<string> = new Set([
  'GRN',
  'VendorStockStatement',
  'VendorDailyPalletStatement',
]);
const VENDOR_REQUIRED: ReadonlySet<string> = new Set(['VendorStockStatement', 'VendorDailyPalletStatement']);

interface Setup {
  documentType: string;
  customerId: string;
  warehouseId: string;
  vendorId: string;
  /** Vendor daily pallet statements are per customer project (BE-185). */
  customerProjectId: string;
  dispatchId: string;
  sourceDocumentRef: string;
}

/** /imports/new — guided import: what & file → columns → stage, check and open the batch. */
export function ImportWizardPage() {
  const can = useCan();
  const navigate = useNavigate();
  const caps = useCapabilities();
  const [step, setStep] = useState<1 | 2>(1);
  // A screen can open the wizard for one document type (e.g. stock statements from Stock reconciliation).
  const search = useSearch({ strict: false }) as { type?: unknown };
  const [setup, setSetup] = useState<Setup>({
    documentType: typeof search.type === 'string' ? search.type : '',
    customerProjectId: '',
    customerId: '',
    warehouseId: '',
    vendorId: '',
    dispatchId: '',
    sourceDocumentRef: '',
  });
  const [file, setFile] = useState<FilePayload>();
  const [fileProblem, setFileProblem] = useState<string>();
  const [sheetName, setSheetName] = useState<string>('');
  const [headerRow, setHeaderRow] = useState(1);
  const [inspection, setInspection] = useState<Inspection>();
  const [mode, setMode] = useState<'profile' | 'manual'>('manual');
  const [profileId, setProfileId] = useState('');
  const [choice, setChoice] = useState<ColumnChoice>({});
  const [saveAs, setSaveAs] = useState('');
  const [problem, setProblem] = useState<string>();
  const [key] = useState(newKey);

  const set = (f: keyof Setup) => (v: string) => setSetup((s) => ({ ...s, [f]: v }));
  const limits = caps.data?.limits;
  const targets = caps.data?.supportedColumnsByDocumentType[setup.documentType] ?? [];
  const required = caps.data?.requiredFieldsByDocumentType[setup.documentType] ?? [];

  const sheet = inspection?.sheets.find((s) => s.sheetName === sheetName) ?? inspection?.sheets[0];
  const headers = useMemo(() => (sheet?.headers ?? []).filter((h) => h && h.trim()), [sheet]);

  const inspect = useMutation({
    mutationFn: (v: { payload: FilePayload; sheet: string; header: number }) =>
      importsApi.inspect({
        ...v.payload,
        sheetName: v.sheet || null,
        headerRowIndex: v.header,
      }),
    onSuccess: (r) => setInspection(r),
  });
  const reinspect = (payload: FilePayload | undefined, s: string, h: number) => {
    if (payload) inspect.mutate({ payload, sheet: s, header: h });
  };

  // BE-045: dispatches come from the server list (scoped by the server), newest first.
  const dispatchList = useQuery({
    queryKey: [...importsKey, 'dispatches'],
    enabled: setup.documentType === 'POD',
    retry: false,
    queryFn: ({ signal }) =>
      api.get<{ items?: { id: string; dispatchNumber?: string }[] }>(`${WH}/dispatches`, {
        signal,
        query: { page: '1', pageSize: '100' },
      }),
  });
  const recentDispatches = useMemo(
    () => (dispatchList.data?.items ?? []).map((x) => ({ id: x.id, number: x.dispatchNumber ?? '' })),
    [dispatchList.data],
  );
  const dispatch = useQuery({
    queryKey: [...importsKey, 'dispatch', setup.dispatchId],
    enabled: !!setup.dispatchId,
    retry: false,
    queryFn: ({ signal }) =>
      api.get<{ header?: { customerId?: string; warehouseId?: string } }>(
        `${WH}/dispatches/${encodeURIComponent(setup.dispatchId)}`,
        { signal },
      ),
  });
  const dispatchHeader = dispatch.data?.header;
  const projects = useQuery({
    queryKey: [...importsKey, 'projects', setup.customerId],
    enabled: setup.documentType === 'VendorDailyPalletStatement' && !!setup.customerId,
    retry: false,
    queryFn: ({ signal }) =>
      api.get<{ items?: { id: string; projectCode?: string; projectName?: string }[] }>(
        '/api/v1/commercial/projects',
        { signal, query: { customerId: setup.customerId, page: '1', pageSize: '100' } },
      ),
  });
  const customerId = (setup.documentType === 'POD' && dispatchHeader?.customerId) || setup.customerId;
  const warehouseId = (setup.documentType === 'POD' && dispatchHeader?.warehouseId) || setup.warehouseId;

  const profiles = useQuery({
    queryKey: [...importsKey, 'mappings', setup.documentType, 'Active'],
    enabled: step === 2 && can(PERM.mappingsView) && !!setup.documentType,
    retry: false,
    queryFn: ({ signal }) =>
      importsApi.listMappings({ documentType: setup.documentType, status: 'Active' }, signal),
  });
  const usableProfiles = (profiles.data ?? []).filter(
    (p) =>
      p.activeVersionId &&
      (!p.partyId || p.partyType !== 'Customer' || p.partyId === customerId) &&
      (!p.warehouseId || p.warehouseId === warehouseId),
  );

  const onFile = async (f: File | undefined) => {
    setFile(undefined);
    setInspection(undefined);
    setFileProblem(undefined);
    if (!f) return;
    if (!/\.(xlsx|csv)$/i.test(f.name)) return setFileProblem('Choose an Excel (.xlsx) or CSV file.');
    const max = limits?.maxFileBytes ?? 5 * 1024 * 1024;
    if (f.size > max) return setFileProblem(`The file is larger than ${formatNumber(max / 1024 / 1024)} MB.`);
    try {
      const payload = await readImportFile(f);
      setFile(payload);
      setSheetName('');
      setHeaderRow(1);
      reinspect(payload, '', 1);
    } catch (e) {
      setFileProblem((e as Error).message);
    }
  };

  const goToColumns = () => {
    setProblem(undefined);
    if (!setup.documentType) return setProblem('Choose what you are importing.');
    if (setup.documentType === 'POD' && !setup.dispatchId)
      return setProblem('Choose the dispatch this proof of delivery belongs to.');
    if (!customerId || !warehouseId) return setProblem('Choose the customer and the warehouse.');
    if (VENDOR_REQUIRED.has(setup.documentType) && !setup.vendorId)
      return setProblem('Choose the vendor whose statement this is.');
    if (setup.documentType === 'VendorDailyPalletStatement' && !setup.customerProjectId)
      return setProblem('Choose the customer project.');
    if (!file || !inspection) return setProblem('Upload the file and wait until its columns are shown.');
    if (headers.length === 0)
      return setProblem('No column headings were found. Check the sheet and header row.');
    setChoice(autoMatch(headers, targets));
    setStep(2);
  };

  const run = useMutation({
    mutationFn: async () => {
      let versionId: string | null = null;
      let pid: string | null = null;
      if (mode === 'profile' && profileId) {
        pid = profileId;
        versionId = usableProfiles.find((p) => p.id === profileId)?.activeVersionId ?? null;
      } else if (saveAs.trim() && can(PERM.mappingsManage)) {
        const activate = can(PERM.mappingsActivate);
        const created = await importsApi.createMapping({
          code: profileCode(saveAs),
          name: saveAs.trim(),
          documentType: setup.documentType,
          fileFormat: file!.fileFormat,
          partyType: 'Customer',
          partyId: customerId,
          warehouseId: null,
          description: null,
          sheetName: sheet?.sheetName ?? null,
          headerRowIndex: headerRow,
          firstDataRowIndex: headerRow + 1,
          columnMappings: toRules(choice, required),
          activateImmediately: activate,
        });
        if (activate && created.activeVersion) {
          pid = created.profile.id;
          versionId = created.activeVersion.id;
        }
      }
      const staged = await importsApi.stage({
        ...file!,
        documentType: setup.documentType,
        customerId,
        warehouseId,
        vendorId: VENDOR_TYPES.has(setup.documentType) ? setup.vendorId || null : null,
        customerProjectId:
          setup.documentType === 'VendorDailyPalletStatement' ? setup.customerProjectId || null : null,
        sourceDispatchId: setup.documentType === 'POD' ? setup.dispatchId : null,
        sourceDocumentRef: setup.sourceDocumentRef.trim() || null,
        sheetName: sheet?.sheetName ?? null,
        headerRowIndex: headerRow,
        firstDataRowIndex: headerRow + 1,
        mappingProfileId: pid,
        mappingProfileVersionId: versionId,
        idempotencyKey: key,
      });
      if (can(PERM.validate))
        await importsApi.validate(staged.batch.id, {
          mappingProfileId: pid,
          mappingProfileVersionId: versionId,
          columnMappings: versionId ? null : toColumnMappings(choice),
          sheetName: sheet?.sheetName ?? null,
          headerRowIndex: headerRow,
          firstDataRowIndex: headerRow + 1,
        });
      return staged.batch.id;
    },
    onSuccess: (id) => void navigate({ to: '/imports/batches/$batchId', params: { batchId: id } }),
  });

  const { missing, duplicates } = choiceProblems(choice, required);
  const columnsOk = mode === 'profile' ? !!profileId : missing.length === 0 && duplicates.length === 0;

  if (!can(PERM.stage))
    return (
      <div>
        <PageHeader
          title="New import"
          crumbs={[{ label: 'Data imports', to: '/imports' }, { label: 'New import' }]}
        />
        <StatusMessage
          kind="denied"
          title="You cannot start imports"
          description="Ask an administrator for permission to stage imports."
        />
      </div>
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="New import"
        description="Upload a spreadsheet, match its columns, then check every row before anything is created."
        crumbs={[{ label: 'Data imports', to: '/imports' }, { label: 'New import' }]}
      />
      <Stepper step={step} />
      {caps.isError ? <ErrorNote error={caps.error} /> : null}

      {step === 1 ? (
        <>
          <Section title="What are you importing?">
            {caps.isPending ? (
              <p className="text-body-s text-fg-muted">Loading…</p>
            ) : (
              <div
                role="radiogroup"
                aria-label="What are you importing?"
                className="grid gap-3 sm:grid-cols-2"
              >
                {(caps.data?.supportedDocumentTypes ?? []).map((t) => {
                  const on = setup.documentType === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => set('documentType')(t)}
                      className={clsx(
                        'rounded-lg border p-4 text-left transition-colors',
                        on ? 'border-brand bg-brand-subtle' : 'border-border-subtle hover:bg-surface-muted',
                      )}
                    >
                      <span className="flex items-center gap-2 font-semibold">
                        <FileSpreadsheet aria-hidden="true" className="size-4" />
                        {docLabel(t)}
                      </span>
                      <span className="mt-1 block text-body-s text-fg-muted">
                        {DOC_TYPES[t]?.blurb ?? 'Imported through the shared import centre.'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </Section>

          <Section title="For whom and where">
            <div className="grid gap-4 sm:grid-cols-2">
              {setup.documentType === 'POD' ? (
                <div className="sm:col-span-2">
                  <PickField
                    label="Dispatch"
                    required
                    searchable
                    options={recentDispatches.map((d) => ({ value: d.id, label: d.number || 'Dispatch' }))}
                    value={setup.dispatchId}
                    onChange={set('dispatchId')}
                    hint={
                      recentDispatches.length
                        ? 'Latest dispatches. Customer and warehouse are taken from the dispatch.'
                        : 'No dispatches found for the warehouses you can see.'
                    }
                  />
                </div>
              ) : null}
              {setup.documentType === 'POD' && dispatchHeader?.customerId ? null : (
                <LookupPick
                  label="Customer (stock owner)"
                  spec={CUSTOMER}
                  required
                  value={setup.customerId}
                  onChange={set('customerId')}
                />
              )}
              {setup.documentType === 'POD' && dispatchHeader?.warehouseId ? null : (
                <LookupPick
                  label="Warehouse"
                  spec={WAREHOUSE}
                  required
                  value={setup.warehouseId}
                  onChange={set('warehouseId')}
                />
              )}
              {setup.documentType === 'VendorDailyPalletStatement' ? (
                <PickField
                  label="Customer project"
                  required
                  searchable
                  options={(projects.data?.items ?? []).map((p) => ({
                    value: p.id,
                    label: [p.projectCode, p.projectName].filter(Boolean).join(' · ') || 'Project',
                  }))}
                  value={setup.customerProjectId}
                  onChange={set('customerProjectId')}
                  hint={customerId ? undefined : 'Choose the customer first.'}
                />
              ) : null}
              {VENDOR_TYPES.has(setup.documentType) ? (
                <LookupPick
                  label={VENDOR_REQUIRED.has(setup.documentType) ? 'Vendor' : 'Vendor (optional)'}
                  required={VENDOR_REQUIRED.has(setup.documentType)}
                  spec={VENDOR}
                  value={setup.vendorId}
                  onChange={set('vendorId')}
                />
              ) : null}
              <TextField
                label="Customer document reference (optional)"
                value={setup.sourceDocumentRef}
                onChange={(e) => set('sourceDocumentRef')(e.target.value)}
                hint="The same reference cannot be imported twice with different content."
              />
            </div>
          </Section>

          <Section title="Upload the file">
            <label className="flex flex-col gap-1 text-body-s">
              <span className="font-medium">
                Spreadsheet <span aria-hidden="true">*</span>
              </span>
              <input
                type="file"
                aria-label="Spreadsheet"
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                className="text-body-s"
                onChange={(e) => void onFile(e.target.files?.[0])}
              />
              <span className="text-caption text-fg-muted">
                {fileHint(limits?.maxFileBytes, limits?.maxRows)}
              </span>
            </label>
            {fileProblem ? (
              <p role="alert" className="mt-2 text-body-s text-danger">
                {fileProblem}
              </p>
            ) : null}
            {inspect.isPending ? <p className="mt-3 text-body-s text-fg-muted">Reading the file…</p> : null}
            {inspect.isError ? (
              <div className="mt-3">
                <ErrorNote error={inspect.error} />
              </div>
            ) : null}
            {inspection && sheet ? (
              <div className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  {inspection.sheets.length > 1 ? (
                    <SelectField
                      label="Sheet"
                      value={sheet.sheetName}
                      options={inspection.sheets
                        .filter((s) => !s.isHidden)
                        .map((s) => ({ value: s.sheetName, label: `${s.sheetName} (${s.totalRows} rows)` }))}
                      onChange={(e) => {
                        setSheetName(e.target.value);
                        reinspect(file, e.target.value, headerRow);
                      }}
                    />
                  ) : null}
                  <SelectField
                    label="Header row"
                    value={String(headerRow)}
                    options={[...new Set([headerRow, ...sheet.candidateHeaderRows, 1, 2, 3, 4, 5])]
                      .sort((a, b) => a - b)
                      .map((n) => ({
                        value: String(n),
                        label: `Row ${n}${sheet.candidateHeaderRows.includes(n) ? ' (looks like headings)' : ''}`,
                      }))}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      setHeaderRow(n);
                      reinspect(file, sheet.sheetName, n);
                    }}
                  />
                </div>
                <p className="text-body-s" role="status">
                  Found <strong>{headers.length}</strong> columns and <strong>{sheet.totalRows}</strong> rows
                  in “{sheet.sheetName}”.
                  {sheet.duplicateHeaders.length
                    ? ` Repeated headings: ${sheet.duplicateHeaders.join(', ')} — only the first is used.`
                    : ''}
                </p>
                <div className="overflow-x-auto rounded-lg border border-border-subtle">
                  <table className="w-full text-body-s">
                    <caption className="sr-only">First rows of the file</caption>
                    <thead className="bg-surface-muted text-left text-caption text-fg-muted">
                      <tr>
                        {headers.map((h) => (
                          <th key={h} scope="col" className="whitespace-nowrap px-3 py-2 font-medium">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sheet.sampleRows.slice(0, 5).map((r, i) => (
                        <tr key={i} className="border-t border-border-subtle">
                          {headers.map((h) => (
                            <td key={h} className="whitespace-nowrap px-3 py-2">
                              {r[h] ?? ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </Section>
        </>
      ) : (
        <Section title="Match the columns">
          {can(PERM.mappingsView) && usableProfiles.length ? (
            <fieldset className="mb-5 space-y-2">
              <legend className="mb-1 text-body-s font-medium">How should the columns be read?</legend>
              <label className="flex items-center gap-2 text-body-s">
                <input
                  type="radio"
                  name="mode"
                  checked={mode === 'profile'}
                  onChange={() => setMode('profile')}
                />
                Use a saved mapping profile
              </label>
              <label className="flex items-center gap-2 text-body-s">
                <input
                  type="radio"
                  name="mode"
                  checked={mode === 'manual'}
                  onChange={() => setMode('manual')}
                />
                Match the columns myself
              </label>
            </fieldset>
          ) : null}
          {mode === 'profile' && usableProfiles.length ? (
            <PickField
              label="Mapping profile"
              required
              options={usableProfiles.map((p) => ({
                value: p.id,
                label: `${p.name} · version ${p.version}`,
              }))}
              value={profileId}
              onChange={setProfileId}
            />
          ) : (
            <>
              <p className="mb-4 text-body-s text-fg-muted">
                We matched what we could recognise. Check each column and choose what it should be imported
                as.
              </p>
              <ColumnMapper
                headers={headers}
                samples={sheet?.sampleRows ?? []}
                targets={targets}
                required={required}
                choice={choice}
                onChoice={setChoice}
              />
              {can(PERM.mappingsManage) ? (
                <div className="mt-4 max-w-md">
                  <TextField
                    label="Save this matching as a profile (optional)"
                    value={saveAs}
                    onChange={(e) => setSaveAs(e.target.value)}
                    hint="Give it a name, e.g. “Acme GRN layout”, to reuse it next time for this customer."
                  />
                </div>
              ) : null}
            </>
          )}
        </Section>
      )}

      {problem ? (
        <p role="alert" className="text-body-s text-danger">
          {problem}
        </p>
      ) : null}
      {run.isError ? <ErrorNote error={run.error} /> : null}

      <StickyActionBar
        summary={
          <span className="text-body-s text-fg-muted">
            {setup.documentType ? docLabel(setup.documentType) : 'Nothing chosen yet'}
            {file ? ` · ${file.sourceFileName}` : ''}
          </span>
        }
      >
        {step === 1 ? (
          <>
            <Button variant="secondary" onClick={() => void navigate({ to: '/imports' })}>
              Cancel
            </Button>
            <Button
              icon={<ArrowRight aria-hidden="true" />}
              onClick={goToColumns}
              disabled={inspect.isPending}
            >
              Next: match columns
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" icon={<ArrowLeft aria-hidden="true" />} onClick={() => setStep(1)}>
              Back
            </Button>
            <Button
              icon={<FileUp aria-hidden="true" />}
              busy={run.isPending}
              disabled={!columnsOk}
              onClick={() => run.mutate()}
            >
              Upload and check rows
            </Button>
          </>
        )}
      </StickyActionBar>
    </div>
  );
}
