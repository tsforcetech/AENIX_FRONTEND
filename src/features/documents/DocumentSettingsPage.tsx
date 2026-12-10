import { useNavigate } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination, type Column } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { FieldShell, SelectField, TextareaField, TextField, inputClasses } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { useToast } from '@/shared/ui/Toast';
import { formatDateTime } from '@/shared/utils/format';
import {
  AUDIENCE_LABEL,
  AUDIENCES,
  DEFAULT_RETENTION,
  LANGUAGES,
  ORIENTATIONS,
  PAGE_SIZE,
  PAGE_SIZES,
  PERM,
  docPaths,
  languageLabel,
  useBranding,
  useDocCan,
  useDocWrite,
  useDocumentTypes,
  useTemplates,
  words,
  type BrandingProfile,
  type DocumentTemplate,
  type DocumentTypeConfig,
} from './documents-api';
import { DocError, DocStatus, Hint } from './docs-ui';
import { MAX_LOGO_BYTES, extensionOf, fileToBase64 } from './files';
import { FieldPicker } from './TemplatePage';

type Tab = 'types' | 'branding' | 'templates';
const crumbs = [{ label: 'Administration' }];

/** Document settings (FE-INT-07-B): document types, letterhead/branding and print layouts. */
export function DocumentSettingsPage() {
  const can = useDocCan();
  const items = [
    ...(can(PERM.templateView) ? [{ value: 'templates', label: 'Layouts' }] : []),
    ...(can(PERM.typeView) ? [{ value: 'types', label: 'Document types' }] : []),
    ...(can(PERM.brandingView) ? [{ value: 'branding', label: 'Letterhead & branding' }] : []),
  ];
  const [tab, setTab] = useState<Tab | undefined>(items[0]?.value as Tab | undefined);
  if (!tab)
    return (
      <div>
        <PageHeader title="Document settings" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to change document settings" />
      </div>
    );
  return (
    <div className="space-y-5">
      <PageHeader
        title="Document settings"
        crumbs={crumbs}
        description="Which documents can be printed, how they look and the company letterhead on them."
      />
      <Tabs label="Document settings" items={items} value={tab} onChange={(v) => setTab(v as Tab)} />
      {tab === 'types' ? <TypesTab /> : null}
      {tab === 'branding' ? <BrandingTab /> : null}
      {tab === 'templates' ? <TemplatesTab /> : null}
    </div>
  );
}

// ---------------- document types ----------------
function TypesTab() {
  const can = useDocCan();
  const q = useDocumentTypes();
  const [editing, setEditing] = useState<DocumentTypeConfig | 'new'>();
  const columns: Column<DocumentTypeConfig>[] = [
    {
      key: 'name',
      header: 'Document',
      cell: (t) => (
        <span>
          <span className="block font-medium text-brand">{t.name}</span>
          <span className="block text-caption text-fg-muted">{t.code}</span>
        </span>
      ),
    },
    { key: 'module', header: 'Area', cell: (t) => t.module, hideOnMobile: true },
    { key: 'record', header: 'Printed from', cell: (t) => words(t.sourceResourceType) },
    {
      key: 'aud',
      header: 'Copies',
      cell: (t) => t.supportedAudiences.map((a) => AUDIENCE_LABEL[a] ?? a).join(', ') || '—',
      hideOnMobile: true,
    },
    { key: 'share', header: 'Portal sharing', cell: (t) => (t.isShareableExternally ? 'Allowed' : 'No') },
    {
      key: 'status',
      header: 'Status',
      cell: (t) => <DocStatus status={t.isActive ? 'Active' : 'Inactive'} />,
    },
  ];
  return (
    <Card>
      <div className="flex justify-end p-5 pb-0">
        {can(PERM.typeManage) ? (
          <Button icon={<Plus aria-hidden="true" className="size-4" />} onClick={() => setEditing('new')}>
            New document type
          </Button>
        ) : null}
      </div>
      <DataTable
        caption="Document types"
        columns={columns}
        rows={q.data}
        rowKey={(t) => t.id}
        loading={q.isPending}
        error={q.error}
        onRetry={() => void q.refetch()}
        onRowClick={can(PERM.typeManage) ? (t) => setEditing(t) : undefined}
        emptyTitle="No document types yet"
        emptyDescription="Add a document type to make it printable, for example a job card or a quotation."
      />
      <TypeDialog value={editing} onClose={() => setEditing(undefined)} />
    </Card>
  );
}

/** Renderer codes the server can print (DocumentSourceResolver.cs:87-190). */
const RENDER_CODES = [
  'QUOTATION',
  'CONTRACT',
  'SALES_ORDER',
  'SERVICE_ORDER',
  'JOB_CARD',
  'WORK_ORDER',
  'JOB_COMPLETION_CERTIFICATE',
  'PURCHASE_ORDER',
  'GRN',
  'RELEASE_ORDER',
  'POD',
  'STOCK_STATEMENT',
  'SALES_INVOICE',
  'TAX_INVOICE',
  'CREDIT_NOTE',
  'PURCHASE_INVOICE',
  'CUSTOMER_RECEIPT',
  'VENDOR_PAYMENT',
  'CUSTOMER_STATEMENT',
  'VENDOR_STATEMENT',
  'FLEET_TRIP_SHEET',
  'RESOURCE_ASSIGNMENT',
  'PICKING_LIST',
  'PACKING_LIST',
  'INVENTORY_ADJUSTMENT',
] as const;

const splitList = (v: string) =>
  v
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-body-s">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function SettingsDialog({
  open,
  title,
  description,
  onClose,
  submit,
  busy,
  error,
  problem,
  onSubmit,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  submit: string;
  busy: boolean;
  error: unknown;
  problem?: string;
  onSubmit: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description} size="xl">
      {open ? (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) onSubmit();
          }}
        >
          {children}
          {problem ? (
            <p role="alert" className="text-body-s text-danger">
              {problem}
            </p>
          ) : null}
          {error ? <DocError error={error} /> : null}
          <div className="sticky bottom-0 flex justify-end gap-2 border-t border-border-subtle bg-surface pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" busy={busy}>
              {submit}
            </Button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}

function TypeDialog({ value, onClose }: { value?: DocumentTypeConfig | 'new'; onClose: () => void }) {
  return value ? <TypeForm key={value === 'new' ? 'new' : value.id} value={value} onClose={onClose} /> : null;
}

function TypeForm({ value, onClose }: { value: DocumentTypeConfig | 'new'; onClose: () => void }) {
  const existing = value === 'new' ? undefined : value;
  const write = useDocWrite<DocumentTypeConfig>();
  const toast = useToast();
  const [f, setF] = useState({
    code: existing?.code ?? '',
    name: existing?.name ?? '',
    module: existing?.module ?? '',
    sourceResourceType: existing?.sourceResourceType ?? '',
    allowedSourceStates: existing?.allowedSourceStates.join(', ') ?? '',
    supportedAudiences: existing?.supportedAudiences ?? ['Internal'],
    requiredPermissionCode: existing?.requiredPermissionCode ?? '',
    templateFamily: existing?.templateFamily ?? '',
    numberingDocumentType: existing?.numberingDocumentType ?? '',
    retentionClass: existing?.retentionClass ?? DEFAULT_RETENTION,
    isShareableExternally: existing?.isShareableExternally ?? false,
    isActive: existing?.isActive ?? true,
  });
  const [problem, setProblem] = useState<string>();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const close = () => {
    write.reset();
    onClose();
  };
  return (
    <SettingsDialog
      open
      title={existing ? `Edit ${existing.name}` : 'New document type'}
      description="Controls which record a document is printed from, who may print it and which copies exist."
      onClose={close}
      submit="Save"
      busy={write.isPending}
      error={write.error}
      problem={problem}
      onSubmit={() => {
        const required: [string, string][] = [
          [f.code, 'Choose the document'],
          [f.name, 'Enter a name'],
          [f.module, 'Enter the area'],
          [f.sourceResourceType, 'Enter the record it is printed from'],
          [f.requiredPermissionCode, 'Enter the permission needed to print it'],
          [f.templateFamily, 'Enter the layout family'],
        ];
        const miss = required.find(([v]) => !v.trim());
        if (miss) return setProblem(`${miss[1]}.`);
        if (!f.supportedAudiences.length) return setProblem('Choose at least one copy.');
        setProblem(undefined);
        write.mutate(
          {
            method: 'put',
            path: docPaths.types,
            body: {
              code: f.code.trim(),
              name: f.name.trim(),
              module: f.module.trim(),
              sourceResourceType: f.sourceResourceType.trim(),
              allowedSourceStates: splitList(f.allowedSourceStates),
              supportedAudiences: f.supportedAudiences,
              requiredPermissionCode: f.requiredPermissionCode.trim(),
              templateFamily: f.templateFamily.trim(),
              numberingDocumentType: f.numberingDocumentType.trim() || null,
              supportedFormats: ['PDF'],
              retentionClass: f.retentionClass.trim() || DEFAULT_RETENTION,
              isShareableExternally: f.isShareableExternally,
              isActive: f.isActive,
            },
          },
          {
            onSuccess: () => {
              toast({ title: `${f.name.trim()} saved` });
              close();
            },
          },
        );
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {existing ? (
          <TextField label="Document" value={words(existing.code)} disabled />
        ) : (
          <SelectField
            label="Document"
            required
            placeholder="Choose…"
            value={f.code}
            onChange={(e) => {
              set('code', e.target.value);
              if (!f.name) set('name', words(e.target.value));
            }}
            options={RENDER_CODES.map((c) => ({ value: c, label: words(c) }))}
          />
        )}
        <TextField label="Name" required value={f.name} onChange={(e) => set('name', e.target.value)} />
        <TextField
          label="Area"
          required
          placeholder="e.g. Commercial, Operations"
          value={f.module}
          onChange={(e) => set('module', e.target.value)}
        />
        <TextField
          label="Printed from (record)"
          required
          placeholder="e.g. Job, Quotation"
          value={f.sourceResourceType}
          onChange={(e) => set('sourceResourceType', e.target.value)}
        />
        <TextField
          label="Permission needed to print"
          required
          value={f.requiredPermissionCode}
          onChange={(e) => set('requiredPermissionCode', e.target.value)}
        />
        <TextField
          label="Layout family"
          required
          value={f.templateFamily}
          onChange={(e) => set('templateFamily', e.target.value)}
        />
        <TextField
          label="Record states that can be printed"
          hint="Separate with commas, e.g. Confirmed, Completed. Leave empty for any state."
          value={f.allowedSourceStates}
          onChange={(e) => set('allowedSourceStates', e.target.value)}
        />
        <TextField
          label="Numbering series"
          hint="Optional."
          value={f.numberingDocumentType}
          onChange={(e) => set('numberingDocumentType', e.target.value)}
        />
        <TextField
          label="Keep for"
          hint="Retention class, e.g. Standard7Years."
          value={f.retentionClass}
          onChange={(e) => set('retentionClass', e.target.value)}
        />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-body-s font-medium">Copies that can be printed</legend>
        <div className="flex flex-wrap gap-4">
          {AUDIENCES.map((a) => (
            <Check
              key={a}
              label={AUDIENCE_LABEL[a] ?? a}
              checked={f.supportedAudiences.includes(a)}
              onChange={(on) =>
                set(
                  'supportedAudiences',
                  on ? [...f.supportedAudiences, a] : f.supportedAudiences.filter((x) => x !== a),
                )
              }
            />
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-4">
        <Check
          label="Can be shared in the customer or vendor portal"
          checked={f.isShareableExternally}
          onChange={(v) => set('isShareableExternally', v)}
        />
        <Check label="Active" checked={f.isActive} onChange={(v) => set('isActive', v)} />
      </div>
      <Hint>Documents are generated as PDF.</Hint>
    </SettingsDialog>
  );
}

// ---------------- branding ----------------
function BrandingTab() {
  const can = useDocCan();
  const q = useBranding();
  const [editing, setEditing] = useState<BrandingProfile | 'new'>();
  const columns: Column<BrandingProfile>[] = [
    {
      key: 'name',
      header: 'Letterhead',
      cell: (b) => (
        <span>
          <span className="block font-medium text-brand">{b.name}</span>
          <span className="block text-caption text-fg-muted">{b.code}</span>
        </span>
      ),
    },
    {
      key: 'logo',
      header: 'Logo',
      cell: (b) =>
        b.logoFileName
          ? `${b.logoFileName}${b.logoWidthPx && b.logoHeightPx ? ` (${b.logoWidthPx}×${b.logoHeightPx})` : ''}`
          : 'No logo',
      hideOnMobile: true,
    },
    { key: 'default', header: 'Default', cell: (b) => (b.isDefault ? 'Default' : '—') },
    {
      key: 'updated',
      header: 'Last changed',
      cell: (b) => formatDateTime(b.updatedAtUtc),
      hideOnMobile: true,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (b) => <DocStatus status={b.isActive ? 'Active' : 'Inactive'} />,
    },
  ];
  return (
    <Card>
      <div className="flex justify-end p-5 pb-0">
        {can(PERM.brandingManage) ? (
          <Button icon={<Plus aria-hidden="true" className="size-4" />} onClick={() => setEditing('new')}>
            New letterhead
          </Button>
        ) : null}
      </div>
      <DataTable
        caption="Letterheads"
        columns={columns}
        rows={q.data}
        rowKey={(b) => b.id}
        loading={q.isPending}
        error={q.error}
        onRetry={() => void q.refetch()}
        onRowClick={can(PERM.brandingManage) ? (b) => setEditing(b) : undefined}
        emptyTitle="No letterhead yet"
        emptyDescription="Add the company logo, header and footer printed on every document."
      />
      {editing ? (
        <BrandingForm
          key={editing === 'new' ? 'new' : editing.id}
          value={editing}
          onClose={() => setEditing(undefined)}
        />
      ) : null}
    </Card>
  );
}

/** Natural size of an image file, for the logo width/height fields. */
async function imageSize(file: File): Promise<{ w: number; h: number } | undefined> {
  try {
    const bmp = await createImageBitmap(file);
    const s = { w: bmp.width, h: bmp.height };
    bmp.close();
    return s;
  } catch {
    return undefined;
  }
}

function BrandingForm({ value, onClose }: { value: BrandingProfile | 'new'; onClose: () => void }) {
  const existing = value === 'new' ? undefined : value;
  const write = useDocWrite<BrandingProfile>();
  const toast = useToast();
  const [f, setF] = useState({
    code: existing?.code ?? '',
    name: existing?.name ?? '',
    headerText: existing?.headerText ?? '',
    footerText: existing?.footerText ?? '',
    arabicHeaderText: existing?.arabicHeaderText ?? '',
    arabicFooterText: existing?.arabicFooterText ?? '',
    paymentInstructions: existing?.paymentInstructions ?? '',
    defaultTermsAndConditions: existing?.defaultTermsAndConditions ?? '',
    isDefault: existing?.isDefault ?? true,
    isActive: existing?.isActive ?? true,
  });
  const [logo, setLogo] = useState<{ file: File; w?: number; h?: number }>();
  const [problem, setProblem] = useState<string>();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const close = () => {
    write.reset();
    onClose();
  };
  const t = (v: string) => v.trim() || null;
  return (
    <SettingsDialog
      open
      title={existing ? `Edit ${existing.name}` : 'New letterhead'}
      description="Printed at the top and bottom of documents. The default letterhead is used unless a layout picks another."
      onClose={close}
      submit="Save"
      busy={write.isPending}
      error={write.error}
      problem={problem}
      onSubmit={async () => {
        if (!f.code.trim() || !f.name.trim()) return setProblem('Enter a code and a name.');
        setProblem(undefined);
        const logoBody = logo
          ? {
              logoFileName: logo.file.name,
              logoContentType:
                logo.file.type || (extensionOf(logo.file.name) === '.png' ? 'image/png' : 'image/jpeg'),
              logoBase64: await fileToBase64(logo.file),
              logoWidthPx: logo.w ?? null,
              logoHeightPx: logo.h ?? null,
            }
          : {};
        write.mutate(
          {
            method: 'put',
            path: docPaths.branding,
            body: {
              code: f.code.trim(),
              name: f.name.trim(),
              ...logoBody,
              headerText: t(f.headerText),
              footerText: t(f.footerText),
              arabicHeaderText: t(f.arabicHeaderText),
              arabicFooterText: t(f.arabicFooterText),
              paymentInstructions: t(f.paymentInstructions),
              defaultTermsAndConditions: t(f.defaultTermsAndConditions),
              isDefault: f.isDefault,
              isActive: f.isActive,
            },
          },
          {
            onSuccess: () => {
              toast({ title: `${f.name.trim()} saved` });
              close();
            },
          },
        );
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="Code"
          required
          disabled={!!existing}
          placeholder="e.g. MAIN"
          value={f.code}
          onChange={(e) => set('code', e.target.value)}
        />
        <TextField label="Name" required value={f.name} onChange={(e) => set('name', e.target.value)} />
        <FieldShell
          label="Logo"
          hint={
            existing?.logoFileName
              ? `Current: ${existing.logoFileName}. Choose a file only to replace it (PNG or JPG, up to 2 MB).`
              : 'PNG or JPG, up to 2 MB.'
          }
          error={logo && logo.file.size > MAX_LOGO_BYTES ? 'The logo can be at most 2 MB.' : undefined}
        >
          {({ id, describedBy }) => (
            <input
              id={id}
              aria-describedby={describedBy}
              type="file"
              accept=".png,.jpg,.jpeg,image/png,image/jpeg"
              className={`${inputClasses} py-2`}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return setLogo(undefined);
                if (!['.png', '.jpg', '.jpeg'].includes(extensionOf(file.name))) {
                  setProblem('The logo must be a PNG or JPG image.');
                  return setLogo(undefined);
                }
                setProblem(undefined);
                const size = await imageSize(file);
                setLogo({ file, w: size?.w, h: size?.h });
              }}
            />
          )}
        </FieldShell>
        {logo?.w ? (
          <p className="self-end text-caption text-fg-muted">
            Logo size {logo.w} × {logo.h} pixels
          </p>
        ) : null}
        <TextareaField
          label="Header"
          value={f.headerText}
          onChange={(e) => set('headerText', e.target.value)}
        />
        <TextareaField
          label="Footer"
          value={f.footerText}
          onChange={(e) => set('footerText', e.target.value)}
        />
        <TextareaField
          label="Header (Arabic)"
          dir="rtl"
          lang="ar"
          value={f.arabicHeaderText}
          onChange={(e) => set('arabicHeaderText', e.target.value)}
        />
        <TextareaField
          label="Footer (Arabic)"
          dir="rtl"
          lang="ar"
          value={f.arabicFooterText}
          onChange={(e) => set('arabicFooterText', e.target.value)}
        />
        <TextareaField
          label="Payment instructions"
          value={f.paymentInstructions}
          onChange={(e) => set('paymentInstructions', e.target.value)}
        />
        <TextareaField
          label="Default terms and conditions"
          value={f.defaultTermsAndConditions}
          onChange={(e) => set('defaultTermsAndConditions', e.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-4">
        <Check
          label="Use as the default letterhead"
          checked={f.isDefault}
          onChange={(v) => set('isDefault', v)}
        />
        <Check label="Active" checked={f.isActive} onChange={(v) => set('isActive', v)} />
      </div>
    </SettingsDialog>
  );
}

// ---------------- templates (layouts) ----------------
function TemplatesTab() {
  const can = useDocCan();
  const navigate = useNavigate();
  const types = useDocumentTypes(can(PERM.typeView));
  const [typeCode, setTypeCode] = useState('');
  const [audience, setAudience] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const q = useTemplates({ documentTypeCode: typeCode, audience, status, page });
  const typeName = (code: string) => types.data?.find((t) => t.code === code)?.name ?? words(code);
  const columns: Column<DocumentTemplate>[] = [
    {
      key: 'name',
      header: 'Layout',
      cell: (t) => (
        <span>
          <span className="block font-medium text-brand">{t.name}</span>
          <span className="block text-caption text-fg-muted">{t.code}</span>
        </span>
      ),
    },
    { key: 'doc', header: 'Document', cell: (t) => typeName(t.documentTypeCode) },
    {
      key: 'aud',
      header: 'Copy for',
      cell: (t) => AUDIENCE_LABEL[t.audience] ?? t.audience,
      hideOnMobile: true,
    },
    { key: 'lang', header: 'Language', cell: (t) => languageLabel(t.language), hideOnMobile: true },
    {
      key: 'ver',
      header: 'Version',
      cell: (t) => `${t.currentVersionNumber}${t.isDefault ? ' · default' : ''}`,
    },
    { key: 'status', header: 'Status', cell: (t) => <DocStatus status={t.status} /> },
  ];
  return (
    <Card>
      <div className="flex flex-wrap items-end gap-3 p-5">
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
          label="Copy for"
          value={audience}
          onChange={(e) => {
            setAudience(e.target.value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'All' },
            ...AUDIENCES.map((a) => ({ value: a, label: AUDIENCE_LABEL[a] ?? a })),
          ]}
        />
        <SelectField
          label="Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'All' },
            { value: 'Draft', label: 'Draft' },
            { value: 'Active', label: 'Active' },
            { value: 'Inactive', label: 'Inactive' },
          ]}
        />
        <div className="ml-auto">
          {can(PERM.templateCreate) ? (
            <Button icon={<Plus aria-hidden="true" className="size-4" />} onClick={() => setCreating(true)}>
              New layout
            </Button>
          ) : null}
        </div>
      </div>
      <DataTable
        caption="Layouts"
        columns={columns}
        rows={q.data?.items}
        rowKey={(t) => t.id}
        loading={q.isPending}
        error={q.error}
        onRetry={() => void q.refetch()}
        onRowClick={(t) =>
          void navigate({ to: '/admin/documents/templates/$templateId', params: { templateId: t.id } })
        }
        emptyTitle="No layouts yet"
        emptyDescription="Without a layout, documents use the standard design. Add one to choose fields, page size and watermark."
        footer={
          q.data && q.data.totalCount > PAGE_SIZE ? (
            <Pagination page={page} pageSize={PAGE_SIZE} total={q.data.totalCount} onPageChange={setPage} />
          ) : undefined
        }
      />
      {creating ? <CreateTemplateForm onClose={() => setCreating(false)} /> : null}
    </Card>
  );
}

function CreateTemplateForm({ onClose }: { onClose: () => void }) {
  const can = useDocCan();
  const types = useDocumentTypes(can(PERM.typeView));
  const branding = useBranding(can(PERM.brandingView));
  const write = useDocWrite<{ template: DocumentTemplate }>();
  const toast = useToast();
  const navigate = useNavigate();
  const [f, setF] = useState({
    code: '',
    name: '',
    documentTypeCode: '',
    audience: 'Internal',
    language: 'en',
    pageSize: 'A4',
    orientation: 'Portrait',
    isDefault: false,
    watermarkText: '',
    brandingProfileId: '',
    permittedFields: [] as string[],
  });
  const [problem, setProblem] = useState<string>();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const close = () => {
    write.reset();
    onClose();
  };
  return (
    <SettingsDialog
      open
      title="New layout"
      description="The layout starts as a draft. Preview it, then make it active from its page."
      onClose={close}
      submit="Create draft"
      busy={write.isPending}
      error={write.error}
      problem={problem}
      onSubmit={() => {
        if (!f.code.trim() || !f.name.trim() || !f.documentTypeCode)
          return setProblem('Enter a code and a name, and choose the document.');
        setProblem(undefined);
        write.mutate(
          {
            method: 'post',
            path: docPaths.templates,
            body: {
              code: f.code.trim(),
              name: f.name.trim(),
              documentTypeCode: f.documentTypeCode,
              audience: f.audience,
              language: f.language,
              pageSize: f.pageSize,
              orientation: f.orientation,
              isDefault: f.isDefault,
              layoutConfigJson: '{}',
              headerConfigJson: null,
              footerConfigJson: null,
              permittedFields: f.permittedFields,
              watermarkText: f.watermarkText.trim() || null,
              brandingProfileId: f.brandingProfileId || null,
            },
          },
          {
            onSuccess: (r) => {
              toast({ title: `${f.name.trim()} created as a draft` });
              close();
              const id = r?.template?.id;
              if (id)
                void navigate({ to: '/admin/documents/templates/$templateId', params: { templateId: id } });
            },
          },
        );
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <TextField
          label="Code"
          required
          placeholder="e.g. JOB-CARD-STD"
          value={f.code}
          onChange={(e) => set('code', e.target.value)}
        />
        <TextField label="Name" required value={f.name} onChange={(e) => set('name', e.target.value)} />
        {can(PERM.typeView) ? (
          <SelectField
            label="Document"
            required
            placeholder={types.isPending ? 'Loading…' : 'Choose…'}
            value={f.documentTypeCode}
            onChange={(e) => set('documentTypeCode', e.target.value)}
            options={(types.data ?? []).map((t) => ({ value: t.code, label: t.name }))}
          />
        ) : (
          <SelectField
            label="Document"
            required
            placeholder="Choose…"
            value={f.documentTypeCode}
            onChange={(e) => set('documentTypeCode', e.target.value)}
            options={RENDER_CODES.map((c) => ({ value: c, label: words(c) }))}
          />
        )}
        <SelectField
          label="Copy for"
          value={f.audience}
          onChange={(e) => set('audience', e.target.value)}
          options={AUDIENCES.map((a) => ({ value: a, label: AUDIENCE_LABEL[a] ?? a }))}
        />
        <SelectField
          label="Language"
          value={f.language}
          onChange={(e) => set('language', e.target.value)}
          options={LANGUAGES.map((l) => ({ value: l.value, label: l.label }))}
        />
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
          placeholder="e.g. COPY"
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
              ...(branding.data ?? []).filter((b) => b.isActive).map((b) => ({ value: b.id, label: b.name })),
            ]}
          />
        ) : null}
      </div>
      <FieldPicker
        value={f.permittedFields}
        onChange={(v) => set('permittedFields', v)}
        customer={f.audience === 'Customer'}
      />
      <Check
        label="Make this the default layout once active"
        checked={f.isDefault}
        onChange={(v) => set('isDefault', v)}
      />
    </SettingsDialog>
  );
}
