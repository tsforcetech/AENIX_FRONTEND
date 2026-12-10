import { useParams } from '@tanstack/react-router';
import { Eye, Pencil, Rocket } from 'lucide-react';
import { useState } from 'react';
import type { ApiFile } from '@/shared/api/http';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField, TextareaField, TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { formatDateTime } from '@/shared/utils/format';
import {
  AUDIENCE_LABEL,
  ORIENTATIONS,
  PAGE_SIZES,
  PERM,
  TEMPLATE_FIELDS,
  docPaths,
  fetchFile,
  languageLabel,
  useBranding,
  useDocCan,
  useDocWrite,
  useTemplate,
  words,
  type DocumentTemplate,
  type TemplateVersion,
} from './documents-api';
import { DocError, DocStatus, Hint, PreviewFrame, RecordPicker } from './docs-ui';
import { recordSourceFor } from './source-records';

const crumbs = [{ label: 'Document settings', to: '/admin/documents' }];

/** Fields a layout may print (server allowlist). Customer layouts never get cost fields (server rule). */
export function FieldPicker({
  value,
  onChange,
  customer,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  customer?: boolean;
}) {
  const fields = TEMPLATE_FIELDS.filter((f) => !(customer && /cost/i.test(f)));
  return (
    <fieldset className="space-y-2">
      <legend className="text-body-s font-medium">Fields printed</legend>
      <p className="text-caption text-fg-muted">Leave all unticked to print the standard fields.</p>
      <div className="grid gap-x-4 gap-y-1 sm:grid-cols-3 lg:grid-cols-4">
        {fields.map((f) => (
          <label key={f} className="flex items-center gap-2 text-body-s">
            <input
              type="checkbox"
              checked={value.includes(f)}
              onChange={(e) => onChange(e.target.checked ? [...value, f] : value.filter((x) => x !== f))}
            />
            {words(f)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** One layout: its versions, editing the draft, preview and making a version active. */
export function TemplatePage() {
  const { templateId } = useParams({ strict: false }) as { templateId: string };
  const can = useDocCan();
  const q = useTemplate(templateId);
  const [editing, setEditing] = useState<TemplateVersion>();
  const [activating, setActivating] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  if (q.error)
    return (
      <div>
        <PageHeader title="Layout" crumbs={crumbs} />
        <DocError error={q.error} />
      </div>
    );
  if (!q.data)
    return (
      <div>
        <PageHeader title="Layout" crumbs={crumbs} />
        <StatusMessage kind="loading" title="Loading layout…" />
      </div>
    );
  const { template: t, versions } = q.data;
  const sorted = [...versions].sort((a, b) => b.versionNumber - a.versionNumber);
  const draft = sorted.find((v) => v.status === 'Draft');
  const columns: Column<TemplateVersion>[] = [
    {
      key: 'n',
      header: 'Version',
      cell: (v) => (
        <span className="font-medium">
          Version {v.versionNumber}
          {v.id === t.activeVersionId ? <span className="ml-2 text-caption text-success">in use</span> : null}
        </span>
      ),
    },
    { key: 'status', header: 'Status', cell: (v) => <DocStatus status={v.status} /> },
    {
      key: 'fields',
      header: 'Fields',
      cell: (v) => (v.permittedFields.length ? v.permittedFields.length : 'Standard'),
    },
    { key: 'wm', header: 'Watermark', cell: (v) => v.watermarkText ?? '—', hideOnMobile: true },
    { key: 'created', header: 'Created', cell: (v) => formatDateTime(v.createdAtUtc), hideOnMobile: true },
    { key: 'pub', header: 'Published', cell: (v) => formatDateTime(v.publishedAtUtc) },
    {
      key: 'edit',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (v) =>
        v.status === 'Draft' && can(PERM.templateEdit) ? (
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Edit version ${v.versionNumber}`}
            icon={<Pencil aria-hidden="true" className="size-4" />}
            onClick={() => setEditing(v)}
          >
            Edit
          </Button>
        ) : null,
    },
  ];
  return (
    <div className="space-y-6">
      <PageHeader
        crumbs={crumbs}
        title={t.name}
        meta={<DocStatus status={t.status} />}
        description={`${words(t.documentTypeCode)} · ${AUDIENCE_LABEL[t.audience] ?? t.audience} · ${languageLabel(t.language)}`}
        actions={
          <>
            {can(PERM.preview) ? (
              <Button
                variant="secondary"
                icon={<Eye aria-hidden="true" className="size-4" />}
                onClick={() => setPreviewing(true)}
              >
                Preview
              </Button>
            ) : null}
            {can(PERM.templateEdit) && draft ? (
              <Button
                variant="secondary"
                icon={<Pencil aria-hidden="true" className="size-4" />}
                onClick={() => setEditing(draft)}
              >
                Edit draft
              </Button>
            ) : null}
            {can(PERM.templateActivate) ? (
              <Button
                icon={<Rocket aria-hidden="true" className="size-4" />}
                onClick={() => setActivating(true)}
              >
                Make active
              </Button>
            ) : null}
          </>
        }
      />
      <Card>
        <CardHeader title="Details" />
        <CardBody>
          <DescriptionList
            columns={3}
            items={[
              { label: 'Code', value: t.code },
              { label: 'Document', value: words(t.documentTypeCode) },
              { label: 'Copy for', value: AUDIENCE_LABEL[t.audience] ?? t.audience },
              { label: 'Language', value: languageLabel(t.language) },
              { label: 'Page', value: `${t.pageSize}, ${t.orientation.toLowerCase()}` },
              { label: 'Default layout', value: t.isDefault ? 'Yes' : 'No' },
              {
                label: 'Version in use',
                value: t.activeVersionId ? `Version ${t.currentVersionNumber}` : 'None yet',
              },
              { label: 'Last changed', value: formatDateTime(t.updatedAtUtc) },
            ]}
          />
        </CardBody>
      </Card>
      <Card>
        <CardHeader
          title="Versions"
          description="Published versions cannot be changed. Only the draft version can be edited."
        />
        <DataTable
          caption="Layout versions"
          columns={columns}
          rows={sorted}
          rowKey={(v) => v.id}
          emptyTitle="No versions"
        />
      </Card>
      {editing ? (
        <EditVersionForm
          key={editing.id}
          template={t}
          version={editing}
          onClose={() => setEditing(undefined)}
        />
      ) : null}
      {activating ? (
        <ActivateForm template={t} versions={sorted} onClose={() => setActivating(false)} />
      ) : null}
      {previewing ? <TemplatePreview template={t} onClose={() => setPreviewing(false)} /> : null}
    </div>
  );
}

const validJson = (v: string) => {
  if (!v.trim()) return true;
  try {
    JSON.parse(v);
    return true;
  } catch {
    return false;
  }
};

function EditVersionForm({
  template,
  version,
  onClose,
}: {
  template: DocumentTemplate;
  version: TemplateVersion;
  onClose: () => void;
}) {
  const can = useDocCan();
  const branding = useBranding(can(PERM.brandingView));
  const write = useDocWrite<TemplateVersion>();
  const toast = useToast();
  const [f, setF] = useState({
    name: template.name,
    pageSize: template.pageSize,
    orientation: template.orientation,
    watermarkText: version.watermarkText ?? '',
    brandingProfileId: version.brandingProfileId ?? '',
    permittedFields: version.permittedFields,
    layoutConfigJson: version.layoutConfigJson,
    headerConfigJson: version.headerConfigJson ?? '',
    footerConfigJson: version.footerConfigJson ?? '',
  });
  const [problem, setProblem] = useState<string>();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const close = () => {
    write.reset();
    onClose();
  };
  return (
    <Dialog open onClose={close} size="xl" title={`Edit draft — version ${version.versionNumber}`}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (write.isPending) return;
          if (!f.name.trim()) return setProblem('Enter a name.');
          if (![f.layoutConfigJson, f.headerConfigJson, f.footerConfigJson].every(validJson))
            return setProblem('The advanced layout settings are not valid. Check the brackets and quotes.');
          setProblem(undefined);
          write.mutate(
            {
              method: 'put',
              path: docPaths.templateVersion(template.id, version.versionNumber),
              body: {
                concurrencyStamp: template.concurrencyStamp,
                name: f.name.trim(),
                pageSize: f.pageSize,
                orientation: f.orientation,
                layoutConfigJson: f.layoutConfigJson.trim() || '{}',
                headerConfigJson: f.headerConfigJson.trim() || null,
                footerConfigJson: f.footerConfigJson.trim() || null,
                permittedFields: f.permittedFields,
                watermarkText: f.watermarkText.trim() || null,
                brandingProfileId: f.brandingProfileId || null,
              },
            },
            {
              onSuccess: () => {
                toast({ title: 'Draft saved' });
                close();
              },
            },
          );
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <TextField label="Name" required value={f.name} onChange={(e) => set('name', e.target.value)} />
          <SelectField
            label="Page size"
            value={f.pageSize}
            onChange={(e) => set('pageSize', e.target.value)}
            options={PAGE_SIZES.map((p) => ({ value: p, label: p }))}
          />
          <SelectField
            label="Orientation"
            value={f.orientation}
            onChange={(e) => set('orientation', e.target.value)}
            options={ORIENTATIONS.map((p) => ({ value: p, label: p }))}
          />
          <TextField
            label="Watermark"
            value={f.watermarkText}
            onChange={(e) => set('watermarkText', e.target.value)}
          />
          {can(PERM.brandingView) ? (
            <SelectField
              label="Letterhead"
              value={f.brandingProfileId}
              onChange={(e) => set('brandingProfileId', e.target.value)}
              options={[
                { value: '', label: 'Default letterhead' },
                ...(branding.data ?? [])
                  .filter((b) => b.isActive)
                  .map((b) => ({ value: b.id, label: b.name })),
              ]}
            />
          ) : null}
        </div>
        <FieldPicker
          value={f.permittedFields}
          onChange={(v) => set('permittedFields', v)}
          customer={template.audience === 'Customer'}
        />
        <details className="rounded-lg border border-border-subtle p-3">
          <summary className="cursor-pointer text-body-s font-medium">Advanced layout settings</summary>
          <div className="mt-3 grid gap-3">
            <Hint>For layout designers. Scripts and database commands are rejected by the server.</Hint>
            <TextareaField
              label="Layout settings"
              className="font-mono"
              value={f.layoutConfigJson}
              onChange={(e) => set('layoutConfigJson', e.target.value)}
            />
            <TextareaField
              label="Header settings"
              className="font-mono"
              value={f.headerConfigJson}
              onChange={(e) => set('headerConfigJson', e.target.value)}
            />
            <TextareaField
              label="Footer settings"
              className="font-mono"
              value={f.footerConfigJson}
              onChange={(e) => set('footerConfigJson', e.target.value)}
            />
          </div>
        </details>
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <DocError error={write.error} /> : null}
        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-border-subtle bg-surface pt-4">
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" busy={write.isPending}>
            Save draft
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function ActivateForm({
  template,
  versions,
  onClose,
}: {
  template: DocumentTemplate;
  versions: TemplateVersion[];
  onClose: () => void;
}) {
  const write = useDocWrite<DocumentTemplate>();
  const toast = useToast();
  const choices = versions.filter((v) => v.status === 'Draft' || v.status === 'Published');
  const [n, setN] = useState(String(choices[0]?.versionNumber ?? ''));
  const [asDefault, setAsDefault] = useState(template.isDefault);
  const close = () => {
    write.reset();
    onClose();
  };
  const chosen = choices.find((v) => String(v.versionNumber) === n);
  return (
    <Dialog
      open
      onClose={close}
      title="Make a version active?"
      description="New documents will use this version. A draft version is published and can no longer be changed."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!chosen || write.isPending) return;
          write.mutate(
            {
              method: 'post',
              path: docPaths.templateActivate(template.id),
              body: {
                versionNumber: chosen.versionNumber,
                concurrencyStamp: template.concurrencyStamp,
                setAsDefault: asDefault,
              },
            },
            {
              onSuccess: () => {
                toast({ title: `Version ${chosen.versionNumber} is now in use` });
                close();
              },
            },
          );
        }}
      >
        {choices.length ? (
          <SelectField
            label="Version"
            value={n}
            onChange={(e) => setN(e.target.value)}
            options={choices.map((v) => ({
              value: String(v.versionNumber),
              label: `Version ${v.versionNumber} (${words(v.status).toLowerCase()})`,
            }))}
          />
        ) : (
          <StatusMessage kind="empty" title="There is no version that can be made active" />
        )}
        <label className="flex items-center gap-2 text-body-s">
          <input type="checkbox" checked={asDefault} onChange={(e) => setAsDefault(e.target.checked)} />
          Use as the default layout for {words(template.documentTypeCode).toLowerCase()} (
          {(AUDIENCE_LABEL[template.audience] ?? template.audience).toLowerCase()})
        </label>
        {write.error ? <DocError error={write.error} /> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" busy={write.isPending} disabled={!chosen}>
            Make active
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** GET /templates/{id}/preview: sample data, or a chosen record. The PDF is shown in a frame. */
function TemplatePreview({ template, onClose }: { template: DocumentTemplate; onClose: () => void }) {
  const source = recordSourceFor(template.documentTypeCode);
  const [recordId, setRecordId] = useState('');
  const [file, setFile] = useState<ApiFile>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const run = async () => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      setFile(await fetchFile.templatePreview(template.id, recordId || undefined));
    } catch (e) {
      setFile(undefined);
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="xl"
      title={`Preview — ${template.name}`}
      description="Uses sample data unless you choose a record."
    >
      <div className="space-y-4">
        {source ? (
          <RecordPicker
            source={source}
            legend={`Preview with a ${source.noun} (optional)`}
            value={recordId}
            onChange={(id) => setRecordId(id)}
          />
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button busy={busy} onClick={() => void run()}>
            {recordId ? 'Preview with this record' : 'Preview with sample data'}
          </Button>
        </div>
        {error ? <DocError error={error} /> : null}
        {file ? <PreviewFrame file={file} title={`Preview of ${template.name}`} /> : null}
      </div>
    </Dialog>
  );
}
