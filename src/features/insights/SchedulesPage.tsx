import { useState } from 'react';
import { Card } from '@/shared/ui/Card';
import { PageHeader } from '@/shared/ui/PageHeader';
import { useCatalogue, useSchedules, type ScheduledReport } from './reporting-api';
import { RunsDialog, SchedulesTable } from './RunnerParts';

/** All scheduled reports of the company (GET /reports/schedules) with their runs. */
export function SchedulesPage() {
  const list = useSchedules(true);
  const cat = useCatalogue();
  const [runsOf, setRunsOf] = useState<ScheduledReport>();
  return (
    <div className="space-y-4">
      <PageHeader
        title="Scheduled reports"
        crumbs={[{ label: 'Reports', to: '/reports' }, { label: 'Scheduled reports' }]}
        description="Reports that run on their own. To add one, open the report, set its filters and choose Schedule this report."
      />
      <Card>
        <SchedulesTable
          schedules={list.data}
          loading={list.isPending}
          error={list.error}
          onRetry={() => void list.refetch()}
          onRuns={setRunsOf}
          reportName={(code) => cat.data?.find((r) => r.reportCode === code)?.displayName ?? code}
        />
      </Card>
      <RunsDialog schedule={runsOf} onClose={() => setRunsOf(undefined)} />
    </div>
  );
}
