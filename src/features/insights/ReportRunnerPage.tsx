import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { Download, Play, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { Pagination } from '@/shared/ui/DataTable';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { formatDate, formatDateTime } from '@/shared/utils/format';
import { FilterFields } from './FilterForm';
import { basisLabel, ReportError, reportErrorText, ResultTable, saveBlob, ServerTotals } from './insights-ui';
import { areaLabel, canRun } from './ReportsCentrePage';
import { DrillDownDialog, SavedFiltersBar, ScheduleSection } from './RunnerParts';
import {
  EXPORT_ALT,
  FILE_FORMATS,
  PERM,
  reportingApi,
  rptKey,
  useCatalogue,
  useSavedFilters,
  type ReportFilter,
} from './reporting-api';
import {
  cellValue,
  filterSpecsFor,
  missingRequired,
  fromPayload,
  humanize,
  rowDrillValues,
  safeFileName,
  toRequest,
  validateFilters,
  type FilterValues,
} from './report-logic';

const PAGE_SIZE = 50;

/** One report: filters generated from its declared parameters, run, totals, drill-down, export, saved filters, schedules. */
export function ReportRunnerPage() {
  const { reportCode } = useParams({ strict: false }) as { reportCode: string };
  const { principal } = useSession();
  const toast = useToast();
  const cat = useCatalogue();
  const def = cat.data?.find((r) => r.reportCode.toUpperCase() === reportCode.toUpperCase());
  const { fields, skipped } = useMemo(
    () =>
      filterSpecsFor({ supportedFilters: def?.supportedFilters ?? [], filterMetadata: def?.filterMetadata }),
    [def],
  );
  const [values, setValues] = useState<FilterValues>({});
  const [request, setRequest] = useState<ReportFilter | undefined>();
  const [formError, setFormError] = useState<string>();
  const [drill, setDrill] = useState<{ filter: ReportFilter; title: string } | undefined>();

  // Apply the user's default saved filter once, when the report opens.
  const saved = useSavedFilters(reportCode);
  const [defaultApplied, setDefaultApplied] = useState(false);
  if (!defaultApplied && def && saved.data) {
    setDefaultApplied(true);
    const d = saved.data.find((f) => f.isDefault);
    if (d) setValues(fromPayload(d.filterPayloadJson, fields));
  }

  const result = useQuery({
    queryKey: [...rptKey, 'execute', reportCode, request],
    enabled: !!request && !!def,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => reportingApi.execute(def!.reportCode, request!, signal),
  });

  const run = (page = 1) => {
    const problem = validateFilters(values) ?? missingRequired(values, fields);
    setFormError(problem);
    if (problem) return;
    setRequest(toRequest(values, fields, page, PAGE_SIZE));
  };

  const formats = (result.data?.supportedExportFormats ?? def?.supportedFormats ?? []).filter((f) =>
    (FILE_FORMATS as readonly string[]).includes(f.toUpperCase()),
  );
  const canExport = (fmt: string) =>
    hasPermission(principal, PERM.export) || hasPermission(principal, EXPORT_ALT[fmt.toUpperCase()] ?? '-');
  const exportFile = useMutation({
    mutationFn: (fmt: string) =>
      reportingApi.export(def!.reportCode, fmt, toRequest(values, fields, 1, PAGE_SIZE)),
    onSuccess: (file, fmt) => {
      const name = safeFileName(
        file.fileName,
        `${def!.reportCode}-${new Date().toISOString().slice(0, 10)}`,
        file.contentType,
      );
      saveBlob(file.blob, name);
      toast({ title: `${fmt} export downloaded` });
    },
  });
  const queueExport = useMutation({
    mutationFn: (fmt: string) =>
      reportingApi.queueExport(def!.reportCode, fmt, toRequest(values, fields, 1, PAGE_SIZE)),
    onSuccess: (job, fmt) =>
      toast({
        title: `Large ${fmt} export queued`,
        body: `It runs in the background (status: ${humanize(job.status)}).`,
      }),
  });

  if (cat.error) return <ReportError error={cat.error} />;
  if (!cat.data) return <StatusMessage kind="loading" title="Loading report…" />;
  if (!def || !def.isActive)
    return (
      <div>
        <PageHeader
          title="Report not found"
          crumbs={[{ label: 'Reports', to: '/reports' }, { label: reportCode }]}
        />
        <StatusMessage
          kind="empty"
          title="This report is not in the catalogue"
          description="Go back to Reports and pick another one."
        />
      </div>
    );

  const crumbs = [
    { label: 'Reports', to: '/reports' },
    { label: areaLabel(def.module) },
    { label: def.displayName },
  ];
  if (def.isRestricted || !canRun(principal, def))
    return (
      <div>
        <PageHeader title={def.displayName} crumbs={crumbs} />
        <StatusMessage
          kind="denied"
          title={def.isRestricted ? 'This report is not available' : 'You do not have access to this report'}
          description={
            def.isRestricted
              ? (def.restrictionReason ?? undefined)
              : 'Ask your administrator for access to this report area.'
          }
        />
      </div>
    );

  const data = result.data;
  const statusValues = data
    ? [
        ...new Set(
          data.rows
            .map((r) => cellValue(r, 'Status') ?? cellValue(r, 'OperationalStatus'))
            .filter((v): v is string => typeof v === 'string'),
        ),
      ]
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title={def.displayName}
        crumbs={crumbs}
        description={def.description}
        meta={<span className="text-caption text-fg-muted">{basisLabel(def.basis)}</span>}
      />

      <Card>
        <CardBody className="space-y-4">
          <SavedFiltersBar
            reportCode={def.reportCode}
            fields={fields}
            values={values}
            saved={saved}
            onApply={(v) => {
              setValues(v);
              setFormError(undefined);
            }}
          />
          <form
            aria-label="Report filters"
            onSubmit={(e) => {
              e.preventDefault();
              run(1);
            }}
            className="space-y-4"
          >
            {fields.length ? (
              <FilterFields
                fields={fields}
                values={values}
                statusSuggestions={statusValues}
                onChange={(name, v) => setValues((s) => ({ ...s, [name]: v }))}
              />
            ) : (
              <p className="text-body-s text-fg-muted">This report has no filters.</p>
            )}
            {skipped.length ? (
              <p className="text-caption text-fg-muted">
                Some filters of this report ({skipped.map((s) => humanize(s.replace(/Id$/, ''))).join(', ')})
                cannot be picked here yet.
              </p>
            ) : null}
            {formError ? (
              <p role="alert" className="text-body-s font-medium text-danger">
                {formError}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                icon={<Play aria-hidden="true" className="size-4" />}
                disabled={result.isFetching}
              >
                {result.isFetching ? 'Running…' : 'Run report'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setValues({});
                  setFormError(undefined);
                }}
              >
                Clear filters
              </Button>
              {def.supportsDrillDown && data ? (
                <Button
                  type="button"
                  variant="secondary"
                  icon={<Search aria-hidden="true" className="size-4" />}
                  onClick={() =>
                    setDrill({
                      filter: toRequest(values, fields, 1, PAGE_SIZE),
                      title: `Contributing records — ${def.displayName}`,
                    })
                  }
                >
                  Check contributing records
                </Button>
              ) : null}
            </div>
          </form>
        </CardBody>
      </Card>

      {result.error ? (
        <ReportError error={result.error} title="The report could not be run" />
      ) : !request ? (
        <StatusMessage
          kind="empty"
          title="Choose your filters and run the report"
          description="Results appear here. Nothing runs until you press Run report."
        />
      ) : !data ? (
        <StatusMessage kind="loading" title="Running report…" />
      ) : (
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
            <div className="space-y-1 text-caption text-fg-muted">
              <p>
                <span className="font-semibold text-fg">{data.totalCount}</span> record
                {data.totalCount === 1 ? '' : 's'}
                {data.appliedFilters.fromDate || data.appliedFilters.toDate
                  ? ` · ${formatDate(data.appliedFilters.fromDate)} – ${formatDate(data.appliedFilters.toDate)}`
                  : ''}
                {data.appliedFilters.effectiveScope === 'Scoped'
                  ? ' · limited to the records you may see'
                  : ''}
              </p>
              <p>Produced {formatDateTime(data.generatedAtUtc)}</p>
            </div>
            {formats.length ? (
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Export">
                {formats.map((f) =>
                  canExport(f) ? (
                    <Button
                      key={f}
                      size="sm"
                      variant="secondary"
                      icon={<Download aria-hidden="true" className="size-4" />}
                      disabled={exportFile.isPending}
                      onClick={() => exportFile.mutate(f)}
                    >
                      {`Export ${f}`}
                    </Button>
                  ) : null,
                )}
                {hasPermission(principal, PERM.exportJobs) && formats.length ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={queueExport.isPending}
                    onClick={() => queueExport.mutate(formats.includes('CSV') ? 'CSV' : formats[0]!)}
                  >
                    Queue large export
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
          {exportFile.error || queueExport.error ? (
            <div className="px-5 pt-3">
              <StatusMessage kind="error" title={reportErrorText(exportFile.error ?? queueExport.error)} />
            </div>
          ) : null}
          {data.restrictedOrUnavailableFields.length ? (
            <p className="px-5 pt-3 text-caption text-warning">
              Hidden for your access: {data.restrictedOrUnavailableFields.map(humanize).join(', ')}.
            </p>
          ) : null}
          <div className="mt-3">
            <ResultTable
              caption={def.displayName}
              columns={data.columns}
              rows={data.rows}
              loading={result.isFetching}
              action={
                def.supportsDrillDown
                  ? {
                      label: (r) =>
                        rowDrillValues(r, def.supportedFilters)
                          ? `Drill down into ${String(cellValue(r, data.columns[0]?.key ?? '') ?? 'this row')}`
                          : undefined,
                      onClick: (r) =>
                        setDrill({
                          filter: toRequest(
                            { ...values, ...rowDrillValues(r, def.supportedFilters) },
                            fields,
                            1,
                            PAGE_SIZE,
                          ),
                          title: `Drill-down — ${String(cellValue(r, data.columns[0]?.key ?? '') ?? '')}`,
                        }),
                    }
                  : undefined
              }
            />
          </div>
          {data.totalCount > data.pageSize ? (
            <Pagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.totalCount}
              onPageChange={(p) => request && setRequest({ ...request, page: p })}
            />
          ) : null}
          <ServerTotals
            currencyTotals={data.currencyTotals}
            grandTotals={data.grandTotals}
            comparisonTotals={data.comparisonTotals}
            reconciliationDifference={data.reconciliationDifference}
          />
        </Card>
      )}

      <ScheduleSection report={def} values={values} fields={fields} />

      <DrillDownDialog reportCode={def.reportCode} drill={drill} onClose={() => setDrill(undefined)} />
    </div>
  );
}
