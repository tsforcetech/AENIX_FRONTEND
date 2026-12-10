import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Download, Printer } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination, type Column } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField, TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { useToast } from '@/shared/ui/Toast';
import { formatDateTime, formatNumber } from '@/shared/utils/format';
import { AttachmentsPanel } from './AttachmentsPanel';
import {
  AUDIENCE_LABEL,
  EXPORT_TYPES,
  PAGE_SIZE,
  PERM,
  docKeys,
  exportLabel,
  fetchFile,
  useArtifacts,
  useDocCan,
  useDocumentTypes,
  useExportHistory,
  words,
  type DocumentArtifact,
  type ExportJob,
} from './documents-api';
import { DocError, DocStatus, Hint, RecordPicker, useFileDownload } from './docs-ui';
import { GenerateDocumentDialog } from './GenerateDocumentDialog';
import { RECORD_SOURCES } from './source-records';

type Tab = 'generated' | 'exports' | 'attachments';

/** Documents library (FE-INT-07-B): generated output, spreadsheet exports and record attachments. */
export function DocumentsPage() {
  const can = useDocCan();
  const [tab, setTab] = useState<Tab>(can(PERM.historyView) ? 'generated' : 'attachments');
  const [printing, setPrinting] = useState(false);
  const canPrint = can(PERM.generate) || can(PERM.preview);
  const items = [
    ...(can(PERM.historyView)
      ? [
          { value: 'generated', label: 'Generated documents' },
          { value: 'exports', label: 'Exports' },
        ]
      : []),
    { value: 'attachments', label: 'Attachments' },
  ];
  return (
    <div className="space-y-5">
      <PageHeader
        title="Documents"
        description="Printed and generated documents, spreadsheet exports and attached files."
        actions={
          canPrint ? (
            <Button
              icon={<Printer aria-hidden="true" className="size-4" />}
              onClick={() => setPrinting(true)}
            >
              Print / generate
            </Button>
          ) : null
        }
      />
      <Tabs label="Document views" items={items} value={tab} onChange={(v) => setTab(v as Tab)} />
      {tab === 'generated' ? (
        <GeneratedList onPrint={canPrint ? () => setPrinting(true) : undefined} />
      ) : null}
      {tab === 'exports' ? <ExportsTab /> : null}
      {tab === 'attachments' ? <AttachmentsTab /> : null}
      <GenerateDocumentDialog open={printing} onClose={() => setPrinting(false)} />
    </div>
  );
}

function GeneratedList({ onPrint }: { onPrint?: () => void }) {
  const can = useDocCan();
  const navigate = useNavigate();
  const types = useDocumentTypes(can(PERM.typeView));
  const [typeCode, setTypeCode] = useState('');
  const [resourceType, setResourceType] = useState('');
  const [page, setPage] = useState(1);
  const q = useArtifacts({ documentTypeCode: typeCode, sourceResourceType: resourceType, page });
  const download = useFileDownload();
  const typeName = (code: string) => types.data?.find((t) => t.code === code)?.name ?? words(code);
  const columns: Column<DocumentArtifact>[] = [
    {
      key: 'doc',
      header: 'Document',
      cell: (a) => (
        <span>
          <span className="block font-medium text-brand">{a.sourceDocumentNumber ?? a.fileName}</span>
          <span className="block text-caption text-fg-muted">{typeName(a.documentTypeCode)}</span>
        </span>
      ),
    },
    { key: 'record', header: 'Record', cell: (a) => words(a.sourceResourceType), hideOnMobile: true },
    {
      key: 'for',
      header: 'Copy for',
      cell: (a) => AUDIENCE_LABEL[a.audience] ?? a.audience,
      hideOnMobile: true,
    },
    {
      key: 'kind',
      header: 'Kind',
      cell: (a) => (a.isReprint ? 'Reprint' : a.isDraft ? 'Draft' : 'Original'),
      hideOnMobile: true,
    },
    { key: 'when', header: 'Generated', cell: (a) => formatDateTime(a.generatedAtUtc ?? a.createdAtUtc) },
    { key: 'status', header: 'Status', cell: (a) => <DocStatus status={a.status} /> },
    {
      key: 'dl',
      header: <span className="sr-only">Download</span>,
      align: 'right',
      cell: (a) =>
        can(PERM.download) && a.status === 'Generated' ? (
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Download ${a.fileName}`}
            busy={download.busy === a.id}
            icon={<Download aria-hidden="true" className="size-4" />}
            onClick={() => void download.run(a.id, () => fetchFile.artifact(a.id), a.fileName)}
          />
        ) : null,
    },
  ];
  const resourceTypes = Object.values(RECORD_SOURCES).map((s) => ({
    value: s.resourceType,
    label: words(s.resourceType),
  }));
  return (
    <Card>
      <div className="grid gap-3 p-5 sm:grid-cols-3">
        {can(PERM.typeView) ? (
          <SelectField
            label="Document"
            value={typeCode}
            onChange={(e) => {
              setTypeCode(e.target.value);
              setPage(1);
            }}
            options={[
              { value: '', label: 'All documents' },
              ...(types.data ?? []).map((t) => ({ value: t.code, label: t.name })),
            ]}
          />
        ) : null}
        <SelectField
          label="Record"
          value={resourceType}
          onChange={(e) => {
            setResourceType(e.target.value);
            setPage(1);
          }}
          options={[{ value: '', label: 'All records' }, ...resourceTypes]}
        />
      </div>
      {download.error ? (
        <div className="px-5 pb-3">
          <DocError error={download.error} />
        </div>
      ) : null}
      <DataTable
        caption="Generated documents"
        columns={columns}
        rows={q.data?.items}
        rowKey={(a) => a.id}
        loading={q.isPending}
        error={q.error}
        onRetry={() => void q.refetch()}
        rowLabel={(a) => `${a.sourceDocumentNumber ?? a.fileName} ${typeName(a.documentTypeCode)}`}
        onRowClick={(a) => void navigate({ to: '/documents/$artifactId', params: { artifactId: a.id } })}
        emptyTitle="No documents generated yet"
        emptyDescription={
          onPrint
            ? 'Use “Print / generate” to make the first one, or open a record and print it.'
            : 'Documents appear here once they are printed from their records.'
        }
        emptyAction={
          onPrint ? (
            <Button size="sm" onClick={onPrint}>
              Print / generate
            </Button>
          ) : undefined
        }
        footer={
          q.data && q.data.totalCount > PAGE_SIZE ? (
            <Pagination page={page} pageSize={PAGE_SIZE} total={q.data.totalCount} onPageChange={setPage} />
          ) : undefined
        }
      />
    </Card>
  );
}

function ExportsTab() {
  const can = useDocCan();
  const [exportType, setExportType] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const q = useExportHistory({ exportType, page });
  const canExport = can(PERM.exportXlsx) || can(PERM.exportCsv);
  const columns: Column<ExportJob>[] = [
    {
      key: 'type',
      header: 'Export',
      cell: (x) => <span className="font-medium">{exportLabel(x.exportType)}</span>,
    },
    { key: 'fmt', header: 'Format', cell: (x) => x.outputFormat },
    {
      key: 'rows',
      header: 'Rows',
      align: 'right',
      cell: (x) => <span className="tabular-nums">{formatNumber(x.rowCount)}</span>,
    },
    { key: 'when', header: 'Requested', cell: (x) => formatDateTime(x.requestedAtUtc) },
    {
      key: 'status',
      header: 'Status',
      cell: (x) => (
        <span className="space-y-1">
          <DocStatus status={x.status} />
          {x.failureReason ? <span className="block text-caption text-danger">{x.failureReason}</span> : null}
        </span>
      ),
    },
  ];
  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-3 p-5">
        <SelectField
          label="Export"
          className="min-w-56"
          value={exportType}
          onChange={(e) => {
            setExportType(e.target.value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'All exports' },
            ...EXPORT_TYPES.map((t) => ({ value: t.value, label: t.label })),
          ]}
        />
        {canExport ? (
          <Button onClick={() => setOpen(true)} icon={<Download aria-hidden="true" className="size-4" />}>
            New export
          </Button>
        ) : null}
      </div>
      <DataTable
        caption="Export history"
        columns={columns}
        rows={q.data?.items}
        rowKey={(x) => x.id}
        loading={q.isPending}
        error={q.error}
        onRetry={() => void q.refetch()}
        emptyTitle="No exports yet"
        emptyDescription={canExport ? 'Use “New export” to download a spreadsheet.' : undefined}
        footer={
          q.data && q.data.totalCount > PAGE_SIZE ? (
            <Pagination page={page} pageSize={PAGE_SIZE} total={q.data.totalCount} onPageChange={setPage} />
          ) : undefined
        }
      />
      <ExportDialog open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}

/** POST /documents/exports (DocumentExportRequest) — the response is the file itself. */
function ExportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const can = useDocCan();
  const download = useFileDownload();
  const qc = useQueryClient();
  const toast = useToast();
  const formats = [
    ...(can(PERM.exportXlsx) ? [{ value: 'XLSX', label: 'Excel (.xlsx)' }] : []),
    ...(can(PERM.exportCsv) ? [{ value: 'CSV', label: 'CSV (.csv)' }] : []),
  ];
  const [type, setType] = useState<string>(EXPORT_TYPES[0].value);
  const [format, setFormat] = useState(formats[0]?.value ?? 'XLSX');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [partyId, setPartyId] = useState('');
  const [problem, setProblem] = useState<string>();
  const spec = EXPORT_TYPES.find((t) => t.value === type)!;
  const partySource =
    spec.party === 'Customer'
      ? RECORD_SOURCES.customer!
      : spec.party === 'Vendor'
        ? RECORD_SOURCES.vendor!
        : undefined;
  const close = () => {
    download.clear();
    setProblem(undefined);
    onClose();
  };
  const submit = async () => {
    if (type === 'StockStatement' && !partyId)
      return setProblem('Choose the customer whose stock to export.');
    if (from && to && from > to) return setProblem('The start date must be on or before the end date.');
    setProblem(undefined);
    const ok = await download.run(
      'export',
      () =>
        fetchFile.exportFile({
          exportType: type,
          outputFormat: format,
          audience: 'Internal',
          partyId: partyId || null,
          fromDate: spec.dates && from ? from : null,
          toDate: spec.dates && to ? to : null,
        }),
      `${type}.${format === 'CSV' ? 'csv' : 'xlsx'}`,
    );
    if (ok) {
      void qc.invalidateQueries({ queryKey: docKeys.all });
      toast({ title: 'Export downloaded' });
      close();
    }
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title="New export"
      description="Download a spreadsheet. It is also recorded in the export history."
      size="lg"
    >
      {open ? (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              label="Export"
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setPartyId('');
              }}
              options={EXPORT_TYPES.map((t) => ({ value: t.value, label: t.label }))}
            />
            <SelectField
              label="Format"
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              options={formats}
            />
            {spec.dates ? (
              <>
                <TextField label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                <TextField label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </>
            ) : null}
          </div>
          {partySource ? (
            <RecordPicker
              source={partySource}
              legend={type === 'StockStatement' ? 'Customer' : `${spec.party} (optional)`}
              required={type === 'StockStatement'}
              value={partyId}
              onChange={(id) => setPartyId(id)}
            />
          ) : null}
          {problem ? (
            <p role="alert" className="text-body-s text-danger">
              {problem}
            </p>
          ) : null}
          {download.error ? <DocError error={download.error} /> : null}
          <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
            <Button type="button" variant="secondary" onClick={close}>
              Close
            </Button>
            <Button type="submit" busy={download.busy === 'export'}>
              Download export
            </Button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}

/** Demonstrates the reusable attachments panel: choose a record, then attach, download or withdraw files. */
function AttachmentsTab() {
  const can = useDocCan();
  const [kind, setKind] = useState('job');
  const [recordId, setRecordId] = useState('');
  const [recordLabel, setRecordLabel] = useState('');
  const source = RECORD_SOURCES[kind]!;
  if (!can(PERM.attachmentUpload) && !can(PERM.attachmentView))
    return <StatusMessage kind="denied" title="You do not have permission to work with attached files" />;
  return (
    <Card className="space-y-5 p-5">
      <Hint>
        Files are attached to a record (a job, an order, a customer…). Choose the record first. Only files
        attached during this visit are listed here; each record’s own screen shows its files.
      </Hint>
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectField
          label="Kind of record"
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            setRecordId('');
            setRecordLabel('');
          }}
          options={Object.values(RECORD_SOURCES).map((s) => ({ value: s.key, label: words(s.resourceType) }))}
        />
      </div>
      <RecordPicker
        key={kind}
        source={source}
        legend={`Which ${source.noun}?`}
        value={recordId}
        onChange={(id, label) => {
          setRecordId(id);
          setRecordLabel(label);
        }}
      />
      {recordId ? (
        <AttachmentsPanel
          key={`${source.resourceType}-${recordId}`}
          sourceResourceType={source.resourceType}
          sourceResourceId={recordId}
          title={`Files for ${recordLabel}`}
        />
      ) : null}
    </Card>
  );
}
