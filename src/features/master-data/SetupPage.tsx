import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/shared/api/http';
import { isProblemDetailsError, userMessageFor } from '@/shared/api/problem-details';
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
import { Badge, type Tone } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { formatDateTime } from '@/shared/utils/format';
import { FieldInput, RequiredNote, orderFields } from './master-ui';
import { MasterIndex } from './GenericMasterPage';
import { prerequisiteLabel } from './readiness';

/**
 * Enterprise initialization (FE-INT-02-A, M001). Source (backend 6b001de):
 *   GET /api/v1/master/setup-readiness  MasterEndpoints.cs L2501 → EnterpriseSetupReadinessDto
 *   GET /api/v1/master/company          L25 master.company.view   → CompanyDto
 *   PUT /api/v1/master/company          L59 master.company.manage → CompanyDto (409 on stale stamp)
 * Readiness is advisory: no mandatory gates. A zero in a restricted category means "not visible",
 * not "no records". The existing DEFAULT company is edited; a second company is never created.
 */
interface SetupStep {
  key: string;
  category: string;
  label: string;
  status: string;
  isMandatory: boolean;
  count: number | string;
  notes: string | null;
}
interface Readiness {
  checkedAtUtc: string;
  company: Record<string, unknown>;
  counts: Record<string, number | string>;
  steps: SetupStep[];
  authorizedCategories?: string[] | null;
  restrictedCategories?: string[] | null;
  administratorReadiness?: Record<string, unknown> | null;
  financialReadiness?: Record<string, unknown> | null;
  /** BE-017: services that cannot be sold or billed yet, with what is missing (operations view only). */
  incompleteServices?: IncompleteService[] | null;
}
interface IncompleteService {
  serviceId: string;
  serviceCode: string;
  serviceName: string;
  missingPrerequisites: string[];
}
type Company = Record<string, unknown> & { concurrencyStamp: string; trn?: string | null };

const READINESS_KEY = ['master', 'setup-readiness'] as const;
const COMPANY_KEY = ['master', 'company'] as const;

const statusTone = (s: string): Tone =>
  /complete|ready|verified/i.test(s)
    ? 'success'
    : /pending|partial|progress|incomplete/i.test(s)
      ? 'warning'
      : /restrict|block|fail/i.test(s)
        ? 'danger'
        : 'neutral';

function ErrorNote({ error }: { error: unknown }) {
  const id = isProblemDetailsError(error) ? error.correlationId : undefined;
  return (
    <StatusMessage
      kind="error"
      title={userMessageFor(error)}
      description={id ? `Reference for support: ${id}` : undefined}
    />
  );
}

export function SetupPage() {
  const { principal } = useSession();
  const canCompany = hasPermission(principal, 'master.company.view');
  const readiness = useQuery({
    queryKey: READINESS_KEY,
    enabled: canCompany,
    queryFn: ({ signal }) => api.get<Readiness>('/api/v1/master/setup-readiness', { signal }),
  });
  return (
    <div className="space-y-5">
      <PageHeader
        title="Enterprise setup"
        description="Company profile, setup status and all connected masters. Status comes from the AENIX server and is advisory."
      />
      {canCompany ? <CompanyCard /> : null}
      {canCompany ? (
        <Card className="p-5">
          <h2 className="mb-3 text-title-s font-semibold">Setup status</h2>
          {readiness.error ? (
            <ErrorNote error={readiness.error} />
          ) : !readiness.data ? (
            <StatusMessage kind="loading" title="Checking setup status…" />
          ) : (
            <ReadinessView r={readiness.data} />
          )}
        </Card>
      ) : null}
      <MasterIndex />
    </div>
  );
}

function ReadinessView({ r }: { r: Readiness }) {
  const restricted = new Set(r.restrictedCategories ?? []);
  return (
    <div className="space-y-4">
      <p className="text-caption text-fg-muted">Checked {formatDateTime(r.checkedAtUtc)} (UAE time)</p>
      <ul className="divide-y divide-border-subtle">
        {r.steps.map((s) => (
          <li key={s.key} className="flex flex-wrap items-start justify-between gap-2 py-2">
            <div>
              <p className="font-medium">
                {s.label}{' '}
                {s.isMandatory ? <span className="text-caption text-fg-muted">(required)</span> : null}
              </p>
              <p className="text-caption text-fg-muted">
                {humanize(s.category)}
                {restricted.has(s.category)
                  ? ' · restricted for you — counts not visible'
                  : ` · ${String(s.count)} ${String(s.count) === '1' ? 'record' : 'records'}`}
                {s.notes ? ` · ${s.notes}` : ''}
              </p>
            </div>
            <Badge tone={statusTone(s.status)}>{humanize(s.status)}</Badge>
          </li>
        ))}
      </ul>
      {r.incompleteServices?.length ? <IncompleteServices list={r.incompleteServices} /> : null}
      {r.restrictedCategories?.length ? (
        <StatusMessage
          kind="empty"
          title="Some categories are restricted for your account"
          description={`${r.restrictedCategories.join(', ')} — a zero there means "not visible to you", not "no records".`}
        />
      ) : null}
      {r.financialReadiness ? (
        <StatusMessage
          kind="empty"
          title={`Finance: ${humanize(String(r.financialReadiness.fin001ControlState ?? 'not reported'))}`}
          description={`${r.financialReadiness.isPostingRestricted ? 'Posting to the ledger is switched off until the accountant signs off the rules. ' : ''}${String(r.financialReadiness.notes ?? '')}`}
        />
      ) : null}
      {r.administratorReadiness ? (
        <p className="text-caption text-fg-muted">
          Administrator:{' '}
          {r.administratorReadiness.adminMfaEnrolled ? 'two-step sign-in on' : 'two-step sign-in not set up'}{' '}
          · {String(r.administratorReadiness.adminPermissionCount ?? '')} permissions ·{' '}
          {String(r.administratorReadiness.authenticationNote ?? '')}
        </p>
      ) : null}
    </div>
  );
}

/** BE-017: services with missing set-up, each linked to the services list where it can be completed. */
function IncompleteServices({ list }: { list: IncompleteService[] }) {
  return (
    <section aria-labelledby="incomplete-services" className="rounded-lg border border-border-subtle p-4">
      <h3 id="incomplete-services" className="mb-1 font-semibold">
        Services not ready ({list.length})
      </h3>
      <p className="mb-3 text-caption text-fg-muted">
        These services are missing set-up. Complete them under Services before using them on quotations and
        jobs.
      </p>
      <ul className="divide-y divide-border-subtle">
        {list.map((s) => (
          <li key={s.serviceId} className="flex flex-wrap items-start justify-between gap-2 py-2">
            <div>
              <p className="font-medium">
                {s.serviceName} <span className="text-caption text-fg-muted">{s.serviceCode}</span>
              </p>
              <p className="text-caption text-fg-muted">
                Missing:{' '}
                {s.missingPrerequisites.length
                  ? s.missingPrerequisites.map(prerequisiteLabel).join(', ')
                  : '—'}
              </p>
            </div>
            <Link
              to="/data/$resource"
              params={{ resource: 'services' }}
              className="text-body-s font-medium text-brand"
              aria-label={`Open services to complete ${s.serviceName}`}
            >
              Open services
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CompanyCard() {
  const { principal } = useSession();
  const canManage = hasPermission(principal, 'master.company.manage');
  const company = useQuery({
    queryKey: COMPANY_KEY,
    queryFn: ({ signal }) => api.get<Company>('/api/v1/master/company', { signal }),
  });
  const [editing, setEditing] = useState(false);
  const c = company.data;
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-title-s font-semibold">Company profile</h2>
        {canManage && c ? (
          <Button
            size="sm"
            variant="secondary"
            icon={<Pencil aria-hidden="true" />}
            onClick={() => setEditing(true)}
          >
            Edit company
          </Button>
        ) : null}
      </div>
      {company.error ? (
        <ErrorNote error={company.error} />
      ) : !c ? (
        <StatusMessage kind="loading" title="Loading company…" />
      ) : (
        <DescriptionList
          items={[
            { label: 'Code', value: String(c.code ?? '—') },
            { label: 'Legal name', value: String(c.legalName ?? '—') },
            { label: 'Trade name', value: String(c.tradeName ?? '—') },
            { label: 'TRN', value: String(c.trn ?? '—') },
            {
              label: 'Country / currency',
              value: `${String(c.countryCode ?? '—')} / ${String(c.currencyCode ?? '—')}`,
            },
            { label: 'City', value: String(c.city ?? '—') },
            { label: 'Email', value: String(c.email ?? '—') },
            { label: 'Phone', value: String(c.phone ?? '—') },
            { label: 'Trade licence', value: String(c.tradeLicenseNumber ?? '—') },
            { label: 'Status', value: String(c.status ?? '—') },
          ]}
        />
      )}
      <Dialog
        open={editing}
        onClose={() => setEditing(false)}
        title="Edit company profile"
        size="lg"
        description="Updates the existing company record. Saving checks that nobody else changed it meanwhile."
      >
        {editing && c ? <CompanyForm company={c} onDone={() => setEditing(false)} /> : null}
      </Dialog>
    </Card>
  );
}

/** Country and currency are chosen from their masters, never typed. */
const COMPANY_LOOKUPS = {
  countryCode: { resource: 'countries', value: 'isoAlpha2' },
  currencyCode: { resource: 'currencies', value: 'isoCode' },
};

/** A masked TRN (contains "*") must never be sent back; the field is left unchanged then. */
export const isMasked = (v: unknown) => typeof v === 'string' && v.includes('*');

function CompanyForm({ company, onDone }: { company: Company; onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  // `country` is a legacy alias of countryCode (EffectiveCountryCode); only countryCode is edited.
  const fields = contractFields('UpdateCompanyRequest').filter(
    (f) => f.name !== 'concurrencyStamp' && f.name !== 'country',
  );
  const masked = isMasked(company.trn);
  const visible = fields.filter((f) => !(masked && f.name === 'trn'));
  const [v, setV] = useState<FormValues>(() => initialValues(fields, company));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.put<Company>('/api/v1/master/company', body),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: COMPANY_KEY });
      void qc.invalidateQueries({ queryKey: READINESS_KEY });
    },
  });
  const conflict = isProblemDetailsError(save.error) && save.error.status === 409;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (save.isPending) return;
        const errs = validate(visible, v);
        setErrors(errs);
        if (Object.keys(errs).length) return;
        const extra: Record<string, unknown> = { concurrencyStamp: company.concurrencyStamp };
        // Server keeps the stored TRN when the value is empty or masked (MasterEndpoints.cs L109–L112),
        // so a masked TRN is sent as null and never echoed back.
        if (masked) extra.trn = null;
        save.mutate(toRequestBody(fields, v, extra), {
          onSuccess: () => {
            toast({ title: 'Company profile saved' });
            onDone();
          },
        });
      }}
    >
      {masked ? (
        <StatusMessage
          kind="empty"
          title="The TRN is masked for your account"
          description="It is not shown or changed here. Ask a user with full company rights to update it."
        />
      ) : null}
      <RequiredNote fields={visible} />
      <div className="grid gap-4 sm:grid-cols-2">
        {orderFields(visible).map((f) => (
          <FieldInput
            key={f.name}
            r={{ lookups: COMPANY_LOOKUPS }}
            f={f}
            value={v[f.name] ?? ''}
            error={errors[f.name]}
            onChange={(val) => setV((p) => ({ ...p, [f.name]: val }))}
          />
        ))}
      </div>
      {conflict ? (
        <StatusMessage
          kind="error"
          title="The company profile was changed by someone else"
          description="It has been reloaded. Close this dialog and apply your change again."
        />
      ) : save.error ? (
        <ErrorNote error={save.error} />
      ) : null}
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" busy={save.isPending} disabled={conflict}>
          Save company
        </Button>
      </div>
    </form>
  );
}
