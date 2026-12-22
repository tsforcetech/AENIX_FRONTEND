import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/shared/api/http';
import { hasPermission } from '@/shared/permissions/permissions';
import { useSession } from '@/shared/auth/session';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { TextareaField, TextField } from '@/shared/ui/Field';
import { Money } from '@/shared/ui/Money';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { d, type Row } from '@/features/ops-shared/ops-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { BILLING_DIRECTIONS } from '@/features/ops-billing/charge-results';
import {
  MEASUREMENT_LABEL,
  MEASUREMENT_SOURCES,
  PRESENTATION_LABEL,
  PRESENTATION_MODES,
  multiSiteBody,
  multiSiteProblems,
  siteTotals,
  type MultiSiteInput,
  type StorageCalc,
} from './delta-api';
import { Panel, StatusBadge, useCan } from './WhCommon';
import { CUSTOMER, WAREHOUSE, WH, qty, useWhGet, useWhWrite, words } from './wh-api';

const VAT_RATE = { resource: 'vat-rates', value: 'id' } as const;
const IMPORT_STAGE = 'operations.imports.stage';
const firstOfMonth = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), 1)).toISOString().slice(0, 10);
};

/**
 * BE-185: storage billing for one customer project across several warehouses, measured per site
 * (occupied pallet positions, equivalent pallets, or the vendor's daily pallet statement).
 *
 * Kept apart from the single-warehouse storage billing on Warehouse → Capacity & billing. The default
 * action is a preview (`persistRun: false`, nothing saved). Saving the calculation for review and
 * confirming the charge are separate, explicit steps. Confirming creates billable charges for the billing
 * workbench only — no invoice, no ledger entry (FIN-001). VAT is never assumed to be zero.
 */
export function MultiSiteStoragePage() {
  const can = useCan();
  const { principal } = useSession();
  const navigate = useNavigate();
  const write = useWhWrite();
  const toast = useToast();
  const [f, setF] = useState<MultiSiteInput>({
    customerId: '',
    customerProjectId: '',
    periodStart: firstOfMonth(),
    periodEnd: new Date().toISOString().slice(0, 10),
    direction: 'CustomerCharge',
    taxProfileId: '',
    presentationMode: 'SeparatePerSite',
    sites: [{ warehouseId: '', measurementSource: 'ActualPalletPosition' }],
  });
  const [problems, setProblems] = useState<string[]>([]);
  const [result, setResult] = useState<{ calc: StorageCalc; saved: boolean }>();
  const [review, setReview] = useState<'Confirm' | 'Reject' | 'RequestCorrection'>();
  const [annexure, setAnnexure] = useState(false);
  const projects = useQuery({
    queryKey: ['ops', 'warehouse', 'projects', f.customerId],
    enabled: !!f.customerId,
    retry: false,
    queryFn: ({ signal }) =>
      api.get<{ items?: { id: string; projectCode?: string; projectName?: string }[] }>(
        '/api/v1/commercial/projects',
        {
          signal,
          query: { customerId: f.customerId, page: '1', pageSize: '100' },
        },
      ),
  });
  const set = <K extends keyof MultiSiteInput>(k: K, v: MultiSiteInput[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setResult(undefined);
  };
  if (!can('storage_calculate'))
    return (
      <div>
        <PageHeader
          title="Storage billing — multi-site"
          crumbs={[{ label: 'Warehouse', to: '/ops/warehouse' }, { label: 'Multi-site storage' }]}
        />
        <StatusMessage kind="denied" title="You do not have permission to calculate storage charges" />
      </div>
    );
  const run = (persist: boolean) => {
    const p = multiSiteProblems(f);
    setProblems(p);
    if (p.length) return;
    write.mutate(
      { method: 'post', path: `${WH}/storage-billing/calculate-multi-site`, body: multiSiteBody(f, persist) },
      {
        onSuccess: (r) => {
          setResult({ calc: r as unknown as StorageCalc, saved: persist });
          toast({ title: persist ? 'Calculation saved for review' : 'Preview ready — nothing was saved' });
        },
      },
    );
  };
  const calc = result?.calc;
  const runRow = calc?.run;
  const issues = [...(calc?.warnings ?? []), ...(calc?.unresolvedPolicies ?? [])];
  const ready = runRow?.readinessStatus === 'Ready' && (calc?.unresolvedPolicies ?? []).length === 0;
  return (
    <div className="space-y-5">
      <PageHeader
        title="Storage billing — multi-site"
        description="One customer project stored across several warehouses. For a single warehouse, use Warehouse → Capacity & billing."
        crumbs={[{ label: 'Warehouse', to: '/ops/warehouse' }, { label: 'Multi-site storage' }]}
        actions={
          hasPermission(principal, IMPORT_STAGE) ? (
            <Button
              variant="secondary"
              onClick={() =>
                void navigate({ to: '/imports/new', search: { type: 'VendorDailyPalletStatement' } as never })
              }
            >
              Import vendor daily pallets
            </Button>
          ) : null
        }
      />
      <Panel title="What to calculate">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <LookupPick
            label="Customer"
            required
            spec={CUSTOMER}
            value={f.customerId}
            onChange={(v) => setF((x) => ({ ...x, customerId: v, customerProjectId: '' }))}
          />
          <PickField
            label="Customer project"
            required
            searchable
            options={(projects.data?.items ?? []).map((p) => ({
              value: p.id,
              label: [p.projectCode, p.projectName].filter(Boolean).join(' · ') || 'Project',
            }))}
            value={f.customerProjectId}
            onChange={(v) => set('customerProjectId', v)}
            hint={f.customerId ? undefined : 'Choose the customer first.'}
          />
          <LookupPick
            label="VAT rate"
            required
            spec={VAT_RATE}
            value={f.taxProfileId}
            onChange={(v) => set('taxProfileId', v)}
          />
          <TextField
            label="From"
            type="date"
            required
            value={f.periodStart}
            onChange={(e) => set('periodStart', e.target.value)}
          />
          <TextField
            label="To"
            type="date"
            required
            value={f.periodEnd}
            onChange={(e) => set('periodEnd', e.target.value)}
          />
          <PickField
            label="Direction"
            required
            options={BILLING_DIRECTIONS.filter(
              (x) =>
                x === 'CustomerCharge' || hasPermission(principal, 'operations.billing.vendor_cost_view'),
            ).map((x) => ({
              value: x,
              label: x === 'CustomerCharge' ? 'Charge the customer' : 'Vendor cost',
            }))}
            value={f.direction}
            onChange={(v) => set('direction', v)}
          />
          <PickField
            label="Charges"
            required
            options={PRESENTATION_MODES.map((m) => ({ value: m, label: PRESENTATION_LABEL[m]! }))}
            value={f.presentationMode}
            onChange={(v) => set('presentationMode', v)}
          />
        </div>
        <h3 className="mb-2 mt-5 font-semibold">Warehouses</h3>
        <ul className="space-y-3">
          {f.sites.map((s, i) => (
            <li key={i} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <LookupPick
                label={`Warehouse ${i + 1}`}
                required
                spec={WAREHOUSE}
                value={s.warehouseId}
                onChange={(v) =>
                  set(
                    'sites',
                    f.sites.map((x, j) => (j === i ? { ...x, warehouseId: v } : x)),
                  )
                }
              />
              <PickField
                label="Measured by"
                required
                options={MEASUREMENT_SOURCES.map((m) => ({ value: m, label: MEASUREMENT_LABEL[m]! }))}
                value={s.measurementSource}
                onChange={(v) =>
                  set(
                    'sites',
                    f.sites.map((x, j) => (j === i ? { ...x, measurementSource: v } : x)),
                  )
                }
              />
              <Button
                variant="ghost"
                aria-label={`Remove warehouse ${i + 1}`}
                icon={<Trash2 />}
                disabled={f.sites.length === 1}
                onClick={() =>
                  set(
                    'sites',
                    f.sites.filter((_, j) => j !== i),
                  )
                }
              />
            </li>
          ))}
        </ul>
        <Button
          className="mt-3"
          size="sm"
          variant="secondary"
          icon={<Plus />}
          onClick={() =>
            set('sites', [...f.sites, { warehouseId: '', measurementSource: 'ActualPalletPosition' }])
          }
        >
          Add warehouse
        </Button>
        {problems.length ? (
          <ul role="alert" className="mt-4 list-disc pl-6 text-body-s text-danger">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : null}
        {write.error && !review ? <ErrorNote error={write.error} /> : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button disabled={write.isPending} onClick={() => run(false)}>
            Preview
          </Button>
          {result && !result.saved ? (
            <Button variant="secondary" disabled={write.isPending} onClick={() => run(true)}>
              Save for review
            </Button>
          ) : null}
        </div>
        <p className="mt-2 text-caption text-fg-muted">
          Preview saves nothing. Save for review keeps the calculation so it can be confirmed; only confirming
          creates charges.
        </p>
      </Panel>
      {calc && runRow ? (
        <CalcResult
          calc={calc}
          saved={!!result?.saved}
          issues={issues}
          canReview={can('period_review')}
          ready={ready}
          onReview={setReview}
          onAnnexure={() => setAnnexure(true)}
        />
      ) : null}
      {review && runRow ? (
        <ReviewDialog
          action={review}
          run={runRow}
          customerProjectId={f.customerProjectId}
          onClose={() => setReview(undefined)}
          onDone={(c) => setResult({ calc: c, saved: true })}
        />
      ) : null}
      {annexure && runRow?.id ? (
        <AnnexureDialog runId={String(runRow.id)} onClose={() => setAnnexure(false)} />
      ) : null}
    </div>
  );
}

function money(v: unknown, cur: unknown) {
  return v == null ? (
    <span className="text-fg-muted">Not available</span>
  ) : (
    <span>
      <Money amount={Number(v)} /> {d(cur)}
    </span>
  );
}

function SitesTable({ sites, caption }: { sites: Row[]; caption: string }) {
  const warehouses = useNames(WAREHOUSE);
  return (
    <DataTable<Row>
      caption={caption}
      exportName={caption}
      rows={sites}
      rowKey={(s) => String(s.warehouseId)}
      emptyTitle="No warehouse results"
      columns={[
        {
          key: 'w',
          header: 'Warehouse',
          cell: (s) => (
            <span className="font-medium">
              {d(s.warehouseName) !== '—' ? d(s.warehouseName) : (warehouses[String(s.warehouseId)] ?? '—')}
            </span>
          ),
        },
        {
          key: 'm',
          header: 'Measured by',
          hideOnMobile: true,
          cell: (s) => MEASUREMENT_LABEL[String(s.measurementSource)] ?? words(s.measurementSource),
        },
        {
          key: 'u',
          header: 'Billable usage',
          align: 'right',
          cell: (s) => `${qty(s.netBillableUsage)} ${d(s.uomCode)}`,
        },
        { key: 'f', header: 'Free', align: 'right', hideOnMobile: true, cell: (s) => qty(s.freeUsage) },
        { key: 'n', header: 'Net', align: 'right', cell: (s) => money(s.netAmount, s.currencyCode) },
        { key: 'v', header: 'VAT', align: 'right', cell: (s) => money(s.vatAmount, s.currencyCode) },
        { key: 'g', header: 'Gross', align: 'right', cell: (s) => money(s.grossAmount, s.currencyCode) },
      ]}
    />
  );
}

function DailyTable({ days }: { days: Row[] }) {
  const warehouses = useNames(WAREHOUSE);
  return (
    <DataTable<Row>
      caption="Daily detail"
      exportName="Storage daily detail"
      rows={days}
      rowKey={(r) => String(r.id ?? `${r.warehouseId}|${r.businessDate}`)}
      emptyTitle="No daily detail"
      columns={[
        { key: 'd', header: 'Day', cell: (r) => d(r.businessDate) },
        {
          key: 'w',
          header: 'Warehouse',
          cell: (r) =>
            d(r.warehouseName) !== '—' ? d(r.warehouseName) : (warehouses[String(r.warehouseId)] ?? '—'),
        },
        {
          key: 'o',
          header: 'Opening',
          align: 'right',
          hideOnMobile: true,
          cell: (r) => qty(r.openingQuantity),
        },
        { key: 'i', header: 'In', align: 'right', hideOnMobile: true, cell: (r) => qty(r.inboundQuantity) },
        { key: 'x', header: 'Out', align: 'right', hideOnMobile: true, cell: (r) => qty(r.outboundQuantity) },
        { key: 'c', header: 'Closing', align: 'right', cell: (r) => qty(r.closingQuantity) },
        {
          key: 'b',
          header: 'Billable',
          align: 'right',
          cell: (r) => `${qty(r.billableQuantity)} ${d(r.uomCode)}`,
        },
        { key: 'r', header: 'Rate', align: 'right', hideOnMobile: true, cell: (r) => qty(r.appliedRate) },
        { key: 'n', header: 'Net', align: 'right', cell: (r) => money(r.netAmount, r.currencyCode) },
        { key: 'l', header: 'Note', hideOnMobile: true, cell: (r) => d(r.limitationsNote) },
      ]}
    />
  );
}

function CalcResult({
  calc,
  saved,
  issues,
  canReview,
  ready,
  onReview,
  onAnnexure,
}: {
  calc: StorageCalc;
  saved: boolean;
  issues: string[];
  canReview: boolean;
  ready: boolean;
  onReview: (a: 'Confirm' | 'Reject' | 'RequestCorrection') => void;
  onAnnexure: () => void;
}) {
  const r = calc.run;
  const [tab, setTab] = useState<'sites' | 'days'>('sites');
  const sites = calc.siteSummaries ?? [];
  const sum = siteTotals(sites);
  const reconciles = !sites.length || Math.abs(sum.net - Number(r.totalCalculatedAmount ?? 0)) < 0.005;
  const status = String(r.status ?? '');
  return (
    <Card>
      <CardBody>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-title-s font-semibold">{saved ? 'Saved calculation' : 'Preview'}</h2>
            {saved ? <StatusBadge s={r.status} /> : <Badge tone="info">Not saved</Badge>}
            <StatusBadge s={r.readinessStatus} />
          </div>
          <div className="flex flex-wrap gap-2">
            {saved && r.id ? (
              <Button size="sm" variant="ghost" onClick={onAnnexure}>
                Annexure
              </Button>
            ) : null}
            {saved && status === 'Preview' && canReview ? (
              <>
                <Button size="sm" variant="secondary" onClick={() => onReview('RequestCorrection')}>
                  Ask for correction
                </Button>
                <Button size="sm" variant="secondary" onClick={() => onReview('Reject')}>
                  Reject
                </Button>
                <Button size="sm" disabled={!ready} onClick={() => onReview('Confirm')}>
                  Confirm charges
                </Button>
              </>
            ) : null}
          </div>
        </div>
        <DescriptionList
          columns={3}
          items={[
            { label: 'Period', value: `${d(r.periodStart)} → ${d(r.periodEnd)}` },
            {
              label: 'Charges',
              value: PRESENTATION_LABEL[String(r.presentationMode)] ?? words(r.presentationMode),
            },
            { label: 'Billable usage', value: `${qty(r.netBillableUsage)} ${d(r.uomCode)}` },
            { label: 'Net', value: money(r.totalCalculatedAmount, r.currencyCode) },
            {
              label: 'VAT',
              value: (
                <span>
                  {money(r.vatAmount, r.currencyCode)}
                  {r.vatRatePercentage != null ? ` at ${qty(r.vatRatePercentage)}%` : ''}
                </span>
              ),
            },
            {
              label: 'Gross',
              value: <span className="font-semibold">{money(r.grossCalculatedAmount, r.currencyCode)}</span>,
            },
          ]}
        />
        {!reconciles ? (
          <p role="alert" className="mt-3 rounded-lg border border-danger/40 bg-danger/10 p-3 text-body-s">
            The warehouse amounts ({sum.net}) do not add up to the total. Do not confirm; ask for a
            correction.
          </p>
        ) : null}
        {issues.length ? (
          <ul className="mt-3 list-disc rounded-lg border border-warning/40 bg-warning/10 p-3 pl-8 text-body-s">
            {issues.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}
        {saved && status === 'Preview' && !ready ? (
          <p className="mt-2 text-caption text-fg-muted">
            Charges can be confirmed once the calculation is ready (no missing rates, VAT or evidence).
          </p>
        ) : null}
        <div className="mt-4">
          <Tabs
            label="Calculation detail"
            items={[
              { value: 'sites', label: 'By warehouse' },
              { value: 'days', label: 'By day' },
            ]}
            value={tab}
            onChange={(v) => setTab(v as 'sites' | 'days')}
          />
          <div className="mt-3">
            {tab === 'sites' ? (
              <SitesTable sites={sites} caption="By warehouse" />
            ) : (
              <DailyTable days={calc.dailyDetails ?? []} />
            )}
          </div>
        </div>
      </CardBody>
    </Card>
  );
}

/** Explicit confirm step: POST …/calculations/{id}/review with the stamp and fingerprint of what was shown. */
function ReviewDialog({
  action,
  run,
  customerProjectId,
  onClose,
  onDone,
}: {
  action: 'Confirm' | 'Reject' | 'RequestCorrection';
  run: StorageCalc['run'];
  customerProjectId: string;
  onClose: () => void;
  onDone: (c: StorageCalc) => void;
}) {
  const write = useWhWrite();
  const toast = useToast();
  const [notes, setNotes] = useState('');
  const [problem, setProblem] = useState<string>();
  const confirm = action === 'Confirm';
  return (
    <Dialog
      open
      size="sm"
      onClose={() => {
        write.reset();
        onClose();
      }}
      title={
        confirm
          ? 'Confirm storage charges?'
          : action === 'Reject'
            ? 'Reject this calculation?'
            : 'Ask for a correction?'
      }
      description={
        confirm
          ? 'Creates billable charges for the billing workbench, as shown in this calculation. No invoice or ledger entry is made. If the stock or rates changed since, the server refuses and you calculate again.'
          : 'No charge is created.'
      }
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!confirm && !notes.trim()) return setProblem('Say why.');
          write.mutate(
            {
              method: 'post',
              path: `${WH}/storage-billing/calculations/${encodeURIComponent(String(run.id))}/review`,
              body: {
                concurrencyStamp: run.concurrencyStamp,
                expectedCalculationFingerprint: run.calculationFingerprint,
                action,
                reviewNotes: notes.trim() || null,
                jobId: null,
                jobServiceLineId: null,
                customerProjectId: customerProjectId || null,
              },
            },
            {
              onSuccess: (r) => {
                const res = r as Row | undefined;
                const charges =
                  (res?.confirmedCharges as Row[] | null | undefined) ??
                  (res?.confirmedCharge ? [res.confirmedCharge as Row] : []);
                toast({ title: confirm ? `${charges.length} storage charge(s) confirmed` : 'Review saved' });
                if (res?.calculation) onDone(res.calculation as unknown as StorageCalc);
                onClose();
              },
            },
          );
        }}
      >
        <TextareaField
          label={confirm ? 'Notes (optional)' : 'Reason'}
          required={!confirm}
          rows={2}
          value={notes}
          error={problem}
          onChange={(e) => setNotes(e.target.value)}
        />
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex gap-2">
          <Button
            type="submit"
            variant={action === 'Reject' ? 'danger' : 'primary'}
            disabled={write.isPending}
          >
            {confirm ? 'Confirm charges' : action === 'Reject' ? 'Reject' : 'Send'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Back
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** GET …/calculations/{id}/annexure: the BE-159 annexure (site summaries, days, linked charges). */
function AnnexureDialog({ runId, onClose }: { runId: string; onClose: () => void }) {
  const q = useWhGet<Row>(`${WH}/storage-billing/calculations/${encodeURIComponent(runId)}/annexure`);
  const a = q.data;
  return (
    <Dialog open size="xl" onClose={onClose} title="Storage annexure">
      {q.error ? <ErrorNote error={q.error} /> : null}
      {!a ? (
        <StatusMessage kind="loading" title="Loading annexure…" />
      ) : (
        <div className="space-y-4">
          <DescriptionList
            columns={3}
            items={[
              { label: 'Period', value: `${d(a.periodStart)} → ${d(a.periodEnd)}` },
              { label: 'Net', value: money(a.totalNetAmount, a.currencyCode) },
              { label: 'VAT', value: money(a.totalVatAmount, a.currencyCode) },
              { label: 'Gross', value: money(a.totalGrossAmount, a.currencyCode) },
              {
                label: 'Linked charges',
                value: String(((a.linkedCharges as Row[] | undefined) ?? []).length),
              },
            ]}
          />
          <SitesTable sites={(a.siteSummaries as Row[] | undefined) ?? []} caption="Annexure by warehouse" />
          <DailyTable days={(a.dailyDetails as Row[] | undefined) ?? []} />
        </div>
      )}
    </Dialog>
  );
}
