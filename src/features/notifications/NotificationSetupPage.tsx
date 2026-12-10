import { Eye, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField, TextareaField, TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { useToast } from '@/shared/ui/Toast';
import { formatDateTime } from '@/shared/utils/format';
import { useOpsWrite } from '@/features/ops-shared/ops-ui';
import { FormDialog, Problem, formGrid } from '@/features/finance/accounts-d-ui';
import { ErrorNote } from '@/features/master-data/master-ui';
import {
  AUDIENCES,
  CHANNELS,
  DEFAULT_TIMING_MODE,
  NOTIF,
  NOTIF_KEY,
  PERM,
  REMINDER_EVENTS,
  allowedVariables,
  channelLabel,
  looksLikeHtml,
  parseVariables,
  placeholdersIn,
  templateProblems,
  useCan,
  useNotifGet,
  words,
  type NotificationRule,
  type NotificationTemplate,
  type RenderedPreview,
} from './notifications-api';

const crumbs = [{ label: 'Administration' }, { label: 'Notification set-up' }];
const channelOptions = CHANNELS.map((c) => ({ value: c, label: channelLabel(c) }));
const audienceOptions = AUDIENCES.map((a) => ({ value: a, label: a === 'Internal' ? 'Staff' : a }));

/** Administration: notification templates (list, new version, preview) and rules (FE-INT-07-A). */
export function NotificationSetupPage() {
  const [tab, setTab] = useState<'templates' | 'rules'>('templates');
  return (
    <div>
      <PageHeader
        title="Notification set-up"
        description="Message templates and the rules that decide who is told about what."
        crumbs={crumbs}
      />
      <Tabs
        label="Section"
        value={tab}
        onChange={(v) => setTab(v as 'templates' | 'rules')}
        items={[
          { value: 'templates', label: 'Templates' },
          { value: 'rules', label: 'Rules' },
        ]}
      />
      <div className="mt-4">{tab === 'templates' ? <TemplatesTab /> : <RulesTab />}</div>
    </div>
  );
}

function TemplatesTab() {
  const can = useCan();
  const [category, setCategory] = useState('');
  const all = useNotifGet<NotificationTemplate[]>(`${NOTIF}/templates`);
  const list = useNotifGet<NotificationTemplate[]>(`${NOTIF}/templates`, !!category, { category });
  const rows = category ? list.data : all.data;
  const categories = [...new Set((all.data ?? []).map((t) => t.category))].sort();
  const [creating, setCreating] = useState<Partial<NotificationTemplate> | undefined>();
  const [previewing, setPreviewing] = useState<NotificationTemplate>();
  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-3 px-5 pt-5">
        <SelectField
          label="Category"
          className="w-56"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="All categories"
          options={categories.map((c) => ({ value: c, label: words(c) }))}
        />
        {can(PERM.templatesManage) ? (
          <Button icon={<Plus aria-hidden="true" />} onClick={() => setCreating({})}>
            New template
          </Button>
        ) : null}
      </div>
      <div className="mt-4">
        <DataTable
          caption="Notification templates"
          rows={rows}
          loading={category ? list.isPending : all.isPending}
          error={category ? list.error : all.error}
          rowKey={(t) => t.id}
          emptyTitle="No templates yet"
          emptyDescription={
            can(PERM.templatesManage)
              ? 'Create a template to define the wording of a notification.'
              : 'An administrator with template rights can add one.'
          }
          columns={[
            {
              key: 'code',
              header: 'Template',
              cell: (t) => (
                <span>
                  <span className="font-medium">{t.templateCode}</span>
                  <span className="block text-caption text-fg-muted">{t.subjectTemplate}</span>
                </span>
              ),
            },
            { key: 'cat', header: 'Category', cell: (t) => words(t.category) },
            { key: 'ch', header: 'Channel', cell: (t) => channelLabel(t.channel) },
            {
              key: 'aud',
              header: 'Audience',
              cell: (t) => (t.audience === 'Internal' ? 'Staff' : t.audience),
              hideOnMobile: true,
            },
            { key: 'lang', header: 'Language', cell: (t) => t.language.toUpperCase(), hideOnMobile: true },
            {
              key: 'ver',
              header: 'Version',
              cell: (t) => (
                <span className="tabular-nums">
                  v{t.versionNumber}{' '}
                  {t.isActive ? <Badge tone="success">In use</Badge> : <Badge>Superseded</Badge>}
                </span>
              ),
            },
            {
              key: 'upd',
              header: 'Updated',
              cell: (t) => formatDateTime(t.updatedAtUtc),
              hideOnMobile: true,
            },
            {
              key: 'act',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              cell: (t) => (
                <span className="flex justify-end gap-1">
                  {t.isActive ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Eye aria-hidden="true" />}
                      aria-label={`Preview ${t.templateCode}`}
                      onClick={() => setPreviewing(t)}
                    >
                      Preview
                    </Button>
                  ) : null}
                  {t.isActive && can(PERM.templatesManage) ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Pencil aria-hidden="true" />}
                      aria-label={`New version of ${t.templateCode}`}
                      onClick={() => setCreating(t)}
                    >
                      New version
                    </Button>
                  ) : null}
                </span>
              ),
            },
          ]}
        />
      </div>
      {creating ? <TemplateDialog base={creating} onClose={() => setCreating(undefined)} /> : null}
      <PreviewDialog template={previewing} onClose={() => setPreviewing(undefined)} />
    </Card>
  );
}

function TemplateDialog({ base, onClose }: { base: Partial<NotificationTemplate>; onClose: () => void }) {
  const write = useOpsWrite(NOTIF_KEY);
  const toast = useToast();
  const isVersion = !!base.templateCode;
  const [v, setV] = useState({
    templateCode: base.templateCode ?? '',
    category: base.category ?? '',
    channel: base.channel ?? 'Email',
    audience: base.audience ?? 'Internal',
    language: base.language ?? 'en',
    subjectTemplate: base.subjectTemplate ?? '',
    bodyTemplate: base.bodyTemplate ?? '',
    variables: base.allowedVariablesJson ? allowedVariables(base as NotificationTemplate).join(', ') : '',
  });
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((p) => ({ ...p, [k]: e.target.value }));
  const used = [...new Set([...placeholdersIn(v.subjectTemplate), ...placeholdersIn(v.bodyTemplate)])];
  return (
    <FormDialog
      open
      title={isVersion ? `New version of ${base.templateCode}` : 'New notification template'}
      description={
        isVersion
          ? 'Saving creates the next version; the current one is kept for history and stops being used.'
          : 'Write the message once; fields in {{double braces}} are filled in when it is sent.'
      }
      onClose={() => {
        write.reset();
        onClose();
      }}
      error={write.error}
      busy={write.isPending}
      submit={isVersion ? 'Save new version' : 'Create template'}
      onSubmit={() => {
        const variables = parseVariables(v.variables);
        const missing = (
          [
            ['templateCode', 'a template code'],
            ['category', 'a category'],
            ['language', 'a language'],
            ['subjectTemplate', 'a subject'],
            ['bodyTemplate', 'the message'],
          ] as const
        ).find(([k]) => !v[k].trim());
        const p = missing
          ? `Enter ${missing[1]}.`
          : templateProblems(v.subjectTemplate, v.bodyTemplate, variables);
        setProblem(p);
        if (p) return;
        write.mutate(
          {
            method: 'post',
            path: `${NOTIF}/templates`,
            body: {
              templateCode: v.templateCode.trim(),
              category: v.category.trim(),
              channel: v.channel,
              audience: v.audience,
              language: v.language.trim(),
              subjectTemplate: v.subjectTemplate,
              bodyTemplate: v.bodyTemplate,
              allowedVariables: variables,
            },
          },
          {
            onSuccess: () => {
              toast({ title: isVersion ? 'New template version saved' : 'Template created' });
              onClose();
            },
          },
        );
      }}
    >
      <div className={formGrid}>
        <TextField
          label="Template code"
          required
          disabled={isVersion}
          value={v.templateCode}
          onChange={set('templateCode')}
          hint="A short name used by rules, e.g. QUOTE_EXPIRING."
        />
        <TextField label="Category" required value={v.category} onChange={set('category')} />
        <TextField
          label="Language"
          required
          disabled={isVersion}
          value={v.language}
          onChange={set('language')}
          hint="Two-letter code, e.g. en or ar."
        />
        <SelectField
          label="Channel"
          required
          disabled={isVersion}
          value={v.channel}
          onChange={set('channel')}
          options={channelOptions}
        />
        <SelectField
          label="Audience"
          required
          disabled={isVersion}
          value={v.audience}
          onChange={set('audience')}
          options={audienceOptions}
        />
      </div>
      <TextField label="Subject" required value={v.subjectTemplate} onChange={set('subjectTemplate')} />
      <TextareaField
        label="Message"
        required
        rows={6}
        value={v.bodyTemplate}
        onChange={set('bodyTemplate')}
      />
      <TextField
        label="Fields that can be filled in"
        value={v.variables}
        onChange={set('variables')}
        hint={
          used.length
            ? `Used in the text: ${used.join(', ')}. Separate names with commas.`
            : 'Separate names with commas, e.g. customerName, quotationNumber.'
        }
      />
      <Problem text={problem} />
    </FormDialog>
  );
}

function PreviewDialog({ template, onClose }: { template?: NotificationTemplate; onClose: () => void }) {
  const write = useOpsWrite([...NOTIF_KEY, 'preview']);
  const [vars, setVars] = useState<Record<string, string>>({});
  const [result, setResult] = useState<RenderedPreview>();
  const close = () => {
    write.reset();
    setVars({});
    setResult(undefined);
    onClose();
  };
  const names = template ? allowedVariables(template) : [];
  return (
    <Dialog open={!!template} onClose={close} title={`Preview ${template?.templateCode ?? ''}`} size="lg">
      {template ? (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            write.mutate(
              {
                method: 'post',
                path: `${NOTIF}/templates/preview`,
                body: {
                  templateCode: template.templateCode,
                  channel: template.channel,
                  audience: template.audience,
                  language: template.language,
                  variables: Object.fromEntries(names.map((n) => [n, vars[n] ?? ''])),
                },
              },
              { onSuccess: (r) => setResult(r as unknown as RenderedPreview) },
            );
          }}
        >
          {names.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {names.map((n) => (
                <TextField
                  key={n}
                  label={`Sample ${words(n).toLowerCase()}`}
                  value={vars[n] ?? ''}
                  onChange={(e) => setVars((p) => ({ ...p, [n]: e.target.value }))}
                />
              ))}
            </div>
          ) : (
            <p className="text-body-s text-fg-muted">This template has no fields to fill in.</p>
          )}
          {write.error ? <ErrorNote error={write.error} /> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={close}>
              Close
            </Button>
            <Button type="submit" busy={write.isPending}>
              Show preview
            </Button>
          </div>
          {result ? (
            <section aria-label="Preview" className="space-y-2 rounded-lg border border-border-subtle p-4">
              <p className="text-caption text-fg-muted">Version {result.versionNumber}</p>
              <p className="font-semibold">{result.subject || '(no subject)'}</p>
              {looksLikeHtml(result.body) ? (
                <iframe
                  title="Message preview"
                  sandbox=""
                  srcDoc={result.body}
                  className="h-64 w-full rounded border border-border-subtle bg-white"
                />
              ) : (
                <p className="whitespace-pre-wrap text-body-s">{result.body}</p>
              )}
            </section>
          ) : null}
        </form>
      ) : null}
    </Dialog>
  );
}

function RulesTab() {
  const can = useCan();
  const rules = useNotifGet<NotificationRule[]>(`${NOTIF}/rules`);
  const templates = useNotifGet<NotificationTemplate[]>(`${NOTIF}/templates`);
  const [editing, setEditing] = useState<Partial<NotificationRule>>();
  const canManage = can(PERM.manage);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <p className="text-body-s text-fg-muted">
          A rule sends a template to a group when an event happens. Reminder rules run with the scheduled
          reminders job.
        </p>
        {canManage ? (
          <Button icon={<Plus aria-hidden="true" />} onClick={() => setEditing({})}>
            New rule
          </Button>
        ) : null}
      </div>
      <div className="mt-4">
        <DataTable
          caption="Notification rules"
          rows={rules.data}
          loading={rules.isPending}
          error={rules.error}
          rowKey={(r) => r.id}
          emptyTitle="No rules yet"
          emptyDescription={canManage ? 'Add a rule to start sending a template.' : undefined}
          columns={[
            {
              key: 'code',
              header: 'Rule',
              cell: (r) => (
                <span>
                  <span className="font-medium">{r.ruleCode}</span>
                  <span className="block text-caption text-fg-muted">
                    {REMINDER_EVENTS[r.eventType]?.label ?? words(r.eventType)}
                  </span>
                </span>
              ),
            },
            { key: 'tpl', header: 'Template', cell: (r) => r.templateCode },
            { key: 'who', header: 'Sent to', cell: (r) => r.recipientRoleOrParty || '—', hideOnMobile: true },
            { key: 'ch', header: 'Channel', cell: (r) => channelLabel(r.channel) },
            {
              key: 'thr',
              header: 'When',
              hideOnMobile: true,
              cell: (r) =>
                r.thresholdValue != null
                  ? `${r.thresholdValue} ${r.thresholdUnit ?? REMINDER_EVENTS[r.eventType]?.unit ?? ''}`.trim()
                  : words(r.timingMode),
            },
            {
              key: 'st',
              header: 'Status',
              cell: (r) => (
                <span className="flex flex-wrap gap-1">
                  {r.isEnabled ? <Badge tone="success">On</Badge> : <Badge>Off</Badge>}
                  {r.isMandatory ? <Badge tone="info">Mandatory</Badge> : null}
                </span>
              ),
            },
            {
              key: 'act',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              cell: (r) =>
                canManage ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Pencil aria-hidden="true" />}
                    aria-label={`Edit ${r.ruleCode}`}
                    onClick={() => setEditing(r)}
                  >
                    Edit
                  </Button>
                ) : null,
            },
          ]}
        />
      </div>
      {editing ? (
        <RuleDialog
          base={editing}
          templates={templates.data ?? []}
          eventTypes={[
            ...new Set([...Object.keys(REMINDER_EVENTS), ...(rules.data ?? []).map((r) => r.eventType)]),
          ]}
          onClose={() => setEditing(undefined)}
        />
      ) : null}
    </Card>
  );
}

/** Local "yyyy-mm-dd" ↔ UTC instant at the start of that day in Dubai (UTC+4, no daylight saving). */
const dayToUtc = (d: string) => (d ? new Date(`${d}T00:00:00+04:00`).toISOString() : null);
const utcToDay = (iso: string | null | undefined) =>
  iso ? new Date(new Date(iso).getTime() + 4 * 3600_000).toISOString().slice(0, 10) : '';

function RuleDialog({
  base,
  templates,
  eventTypes,
  onClose,
}: {
  base: Partial<NotificationRule>;
  templates: NotificationTemplate[];
  eventTypes: string[];
  onClose: () => void;
}) {
  const write = useOpsWrite(NOTIF_KEY);
  const toast = useToast();
  const editing = !!base.ruleCode;
  const [v, setV] = useState({
    ruleCode: base.ruleCode ?? '',
    eventType: base.eventType ?? '',
    templateCode: base.templateCode ?? '',
    recipientRoleOrParty: base.recipientRoleOrParty ?? '',
    channel: base.channel ?? 'Internal',
    thresholdValue: base.thresholdValue != null ? String(base.thresholdValue) : '',
    isEnabled: base.isEnabled ?? true,
    isMandatory: base.isMandatory ?? false,
    from: utcToDay(base.effectiveFromUtc),
    to: utcToDay(base.effectiveToUtc),
  });
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((p) => ({ ...p, [k]: e.target.value }));
  const reminder = REMINDER_EVENTS[v.eventType];
  const tplCodes = [...new Set(templates.filter((t) => t.isActive).map((t) => t.templateCode))];
  if (v.templateCode && !tplCodes.includes(v.templateCode)) tplCodes.push(v.templateCode);
  return (
    <FormDialog
      open
      size="lg"
      title={editing ? `Edit rule ${base.ruleCode}` : 'New notification rule'}
      onClose={() => {
        write.reset();
        onClose();
      }}
      error={write.error}
      busy={write.isPending}
      submit={editing ? 'Save rule' : 'Create rule'}
      onSubmit={() => {
        const p = !v.ruleCode.trim()
          ? 'Enter a rule code.'
          : !v.eventType
            ? 'Choose the event.'
            : !v.templateCode
              ? 'Choose a template.'
              : !v.recipientRoleOrParty.trim()
                ? 'Enter who receives it.'
                : v.thresholdValue && !/^\d+$/.test(v.thresholdValue)
                  ? 'Enter a whole number of days.'
                  : v.from && v.to && v.to < v.from
                    ? 'The end date must be on or after the start date.'
                    : undefined;
        setProblem(p);
        if (p) return;
        write.mutate(
          {
            method: 'put',
            path: `${NOTIF}/rules`,
            body: {
              ruleCode: v.ruleCode.trim(),
              eventType: v.eventType,
              templateCode: v.templateCode,
              recipientRoleOrParty: v.recipientRoleOrParty.trim(),
              channel: v.channel,
              timingMode: base.timingMode ?? DEFAULT_TIMING_MODE,
              isMandatory: v.isMandatory,
              isEnabled: v.isEnabled,
              thresholdValue: v.thresholdValue ? Number(v.thresholdValue) : null,
              thresholdUnit: v.thresholdValue ? (base.thresholdUnit ?? null) : null,
              effectiveFromUtc: dayToUtc(v.from),
              effectiveToUtc: dayToUtc(v.to),
            },
          },
          {
            onSuccess: () => {
              toast({ title: editing ? 'Rule saved' : 'Rule created' });
              onClose();
            },
          },
        );
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="Rule code"
          required
          disabled={editing}
          value={v.ruleCode}
          onChange={set('ruleCode')}
          hint="A short unique name, e.g. QUOTE_EXPIRY_3D."
        />
        <SelectField
          label="Event"
          required
          value={v.eventType}
          onChange={set('eventType')}
          placeholder="Choose…"
          options={eventTypes.map((e) => ({ value: e, label: REMINDER_EVENTS[e]?.label ?? words(e) }))}
        />
        <SelectField
          label="Template"
          required
          value={v.templateCode}
          onChange={set('templateCode')}
          placeholder={tplCodes.length ? 'Choose…' : 'No templates yet'}
          options={tplCodes.map((c) => ({ value: c, label: c }))}
        />
        <SelectField
          label="Channel"
          required
          value={v.channel}
          onChange={set('channel')}
          options={channelOptions}
        />
        <TextField
          label="Sent to"
          required
          value={v.recipientRoleOrParty}
          onChange={set('recipientRoleOrParty')}
          hint="The role or party that receives it, e.g. Sales manager."
        />
        <TextField
          label={reminder ? `Days before expiry` : 'Threshold'}
          inputMode="numeric"
          value={v.thresholdValue}
          onChange={set('thresholdValue')}
          hint={reminder ? `Leave empty for the standard ${reminder.defaultValue} days.` : 'Optional.'}
        />
        <TextField label="Active from" type="date" value={v.from} onChange={set('from')} />
        <TextField label="Active until" type="date" value={v.to} onChange={set('to')} />
      </div>
      <div className="flex flex-wrap gap-6 text-body-s">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className="size-4"
            checked={v.isEnabled}
            onChange={(e) => setV((p) => ({ ...p, isEnabled: e.target.checked }))}
          />
          Rule is on
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className="size-4"
            checked={v.isMandatory}
            onChange={(e) => setV((p) => ({ ...p, isMandatory: e.target.checked }))}
          />
          Mandatory (people cannot switch it off)
        </label>
      </div>
      <Problem text={problem} />
      {!templates.length ? (
        <StatusMessage
          kind="empty"
          title="Create a template first"
          description="A rule needs a template to send."
        />
      ) : null}
    </FormDialog>
  );
}
