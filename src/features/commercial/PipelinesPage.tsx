import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { DataTable } from '@/shared/ui/DataTable';
import { TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LineGrid, checkLines, toLines, type GridCol, type GridValue } from '@/features/ops-shared/LineGrid';
import { DocDialog } from '@/features/ops-warehouse/WhForms';
import {
  COM,
  comPath,
  comTone,
  useComCan,
  useComGet,
  useComWrite,
  STAGE_TYPES,
  type Pipeline,
} from './commercial-api';
import { ConfirmDialog } from './commercial-ui';

const cols: GridCol[] = [
  { key: 'stageCode', label: 'Stage code', required: true, width: '14%' },
  { key: 'stageName', label: 'Stage name', required: true, width: '22%' },
  {
    key: 'stageType',
    label: 'Type',
    kind: 'pick',
    required: true,
    options: STAGE_TYPES.map((s) => ({ value: s, label: s })),
  },
  { key: 'displayOrder', label: 'Order', kind: 'number', required: true },
  { key: 'probability', label: 'Win %', kind: 'number', required: true },
  { key: 'followUpDays', label: 'Follow up (days)', kind: 'number' },
  { key: 'colour', label: 'Colour' },
];
const blank: GridValue = {
  stageCode: '',
  stageName: '',
  stageType: 'Open',
  displayOrder: '',
  probability: '0',
  followUpDays: '',
  colour: '',
};
const STARTER: GridValue[] = [
  { ...blank, stageCode: 'NEW', stageName: 'New', displayOrder: '1', probability: '10' },
  { ...blank, stageCode: 'QUAL', stageName: 'Qualified', displayOrder: '2', probability: '40' },
  { ...blank, stageCode: 'WON', stageName: 'Won', stageType: 'Won', displayOrder: '3', probability: '100' },
  { ...blank, stageCode: 'LOST', stageName: 'Lost', stageType: 'Lost', displayOrder: '4', probability: '0' },
];

/** M019 enquiry pipelines — GET/POST /enquiry-pipelines, PUT /{id} (stages replaced), activate/deactivate. */
export function PipelinesPage() {
  const can = useComCan();
  const write = useComWrite();
  const toast = useToast();
  const q = useComGet<Pipeline[]>(`${COM}/enquiry-pipelines`, can('config.view'));
  const [edit, setEdit] = useState<Pipeline | 'new'>();
  const [off, setOff] = useState<Pipeline>();
  if (!can('config.view'))
    return (
      <div>
        <PageHeader title="Enquiry pipelines" />
        <StatusMessage kind="denied" title="You do not have permission to view commercial setup" />
      </div>
    );
  const manage = can('config.manage');
  const toggle = (p: Pipeline) =>
    write.mutate(
      {
        method: 'post',
        path: comPath('enquiry-pipelines', p.pipeline.id, p.pipeline.isActive ? '/deactivate' : '/activate'),
        body: { concurrencyStamp: p.pipeline.concurrencyStamp, reason: null },
      },
      {
        onSuccess: () => {
          toast({ title: p.pipeline.isActive ? 'Pipeline deactivated' : 'Pipeline activated' });
          setOff(undefined);
        },
      },
    );
  return (
    <div className="space-y-5">
      <PageHeader
        title="Enquiry pipelines"
        description="The stages an enquiry moves through. Won and Lost stages close the enquiry."
        crumbs={[{ label: 'Setup', to: '/setup' }, { label: 'Enquiry pipelines' }]}
        actions={
          manage ? (
            <Button icon={<Plus aria-hidden="true" />} onClick={() => setEdit('new')}>
              New pipeline
            </Button>
          ) : null
        }
      />
      {q.error ? <ErrorNote error={q.error} /> : null}
      {write.error && !edit && !off ? <ErrorNote error={write.error} /> : null}
      <DataTable
        caption="Enquiry pipelines"
        rows={q.data ?? []}
        loading={q.isPending}
        rowKey={(p) => p.pipeline.id}
        emptyTitle="No pipelines yet"
        emptyDescription={
          manage ? (
            <span className="flex flex-col items-center gap-3">
              <span>Create one to track enquiries stage by stage. It starts with suggested stages.</span>
              <Button size="sm" onClick={() => setEdit('new')}>
                New pipeline
              </Button>
            </span>
          ) : (
            'Ask an administrator to set up the enquiry stages.'
          )
        }
        columns={[
          {
            key: 'c',
            header: 'Pipeline',
            cell: (p) => (
              <div>
                <span className="font-medium">{p.pipeline.code}</span>
                <span className="block text-caption text-fg-muted">
                  {p.pipeline.name}
                  {p.pipeline.isDefault ? ' · default' : ''}
                </span>
              </div>
            ),
          },
          {
            key: 's',
            header: 'Stages',
            cell: (p) => (
              <div className="flex flex-wrap gap-1">
                {[...p.stages]
                  .sort((a, b) => a.displayOrder - b.displayOrder)
                  .map((s) => (
                    <Badge key={s.id} tone={comTone(s.stageType === 'Open' ? 'Draft' : s.stageType)}>
                      {s.stageName} · {s.probability}%
                    </Badge>
                  ))}
              </div>
            ),
          },
          {
            key: 'a',
            header: 'Status',
            cell: (p) => (
              <Badge tone={p.pipeline.isActive ? 'success' : 'neutral'}>
                {p.pipeline.isActive ? 'Active' : 'Inactive'}
              </Badge>
            ),
          },
          {
            key: 'x',
            header: 'Actions',
            cell: (p) =>
              manage ? (
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Edit ${p.pipeline.code}`}
                    onClick={() => setEdit(p)}
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`${p.pipeline.isActive ? 'Deactivate' : 'Activate'} ${p.pipeline.code}`}
                    disabled={write.isPending}
                    onClick={() => (p.pipeline.isActive ? setOff(p) : toggle(p))}
                  >
                    {p.pipeline.isActive ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              ) : null,
          },
        ]}
      />
      {off ? (
        <ConfirmDialog
          open
          title={`Deactivate ${off.pipeline.code}?`}
          message="New enquiries can no longer use this pipeline. Enquiries already on it keep their stages and history. You can activate it again later."
          confirmLabel="Deactivate"
          pending={write.isPending}
          error={write.error}
          onConfirm={() => toggle(off)}
          onClose={() => {
            write.reset();
            setOff(undefined);
          }}
        />
      ) : null}
      {edit ? (
        <PipelineDialog
          key={edit === 'new' ? 'new' : edit.pipeline.id}
          edit={edit}
          onClose={() => setEdit(undefined)}
        />
      ) : null}
    </div>
  );
}

function PipelineDialog({ edit, onClose }: { edit: Pipeline | 'new'; onClose: () => void }) {
  const write = useComWrite();
  const toast = useToast();
  const cur = edit === 'new' ? undefined : edit;
  const [code, setCode] = useState(cur?.pipeline.code ?? '');
  const [name, setName] = useState(cur?.pipeline.name ?? '');
  const [isDefault, setIsDefault] = useState(cur?.pipeline.isDefault ?? false);
  const [rows, setRows] = useState<GridValue[]>(
    cur
      ? [...cur.stages]
          .sort((a, b) => a.displayOrder - b.displayOrder)
          .map((s) => ({
            stageCode: s.stageCode,
            stageName: s.stageName,
            stageType: s.stageType,
            displayOrder: String(s.displayOrder),
            probability: String(s.probability),
            followUpDays: s.followUpDays == null ? '' : String(s.followUpDays),
            colour: s.colour ?? '',
          }))
      : STARTER,
  );
  const [errors, setErrors] = useState<Record<number, string>>();
  const [problem, setProblem] = useState<string>();
  return (
    <DocDialog
      open
      onClose={() => {
        write.reset();
        onClose();
      }}
      title={cur ? `Edit ${cur.pipeline.code}` : 'New enquiry pipeline'}
      description={
        cur
          ? 'Saving replaces the stages. Enquiries keep their history.'
          : 'Start from the suggested stages and adjust them.'
      }
      submitLabel={cur ? 'Save' : 'Create'}
      pending={write.isPending}
      error={write.error}
      problem={problem}
      onSubmit={() => {
        setProblem(undefined);
        if (!cur && !code.trim()) return setProblem('Enter a code.');
        if (!name.trim()) return setProblem('Enter a name.');
        const errs = checkLines(rows, cols);
        rows.forEach((r, i) => {
          const p = Number(r.probability);
          if (!errs[i] && (p < 0 || p > 100)) errs[i] = 'Win % must be between 0 and 100.';
        });
        setErrors(errs);
        if (Object.keys(errs).length) return;
        const stages = toLines(rows, cols);
        write.mutate(
          cur
            ? {
                method: 'put',
                path: comPath('enquiry-pipelines', cur.pipeline.id),
                body: {
                  name: name.trim(),
                  divisionId: cur.pipeline.divisionId,
                  isDefault,
                  stages,
                  concurrencyStamp: cur.pipeline.concurrencyStamp,
                },
              }
            : {
                method: 'post',
                path: `${COM}/enquiry-pipelines`,
                body: { code: code.trim(), name: name.trim(), divisionId: null, isDefault, stages },
              },
          {
            onSuccess: () => {
              toast({ title: cur ? 'Pipeline saved' : 'Pipeline created' });
              onClose();
            },
          },
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label="Code"
          required
          disabled={!!cur}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          hint={cur ? 'The code cannot change.' : undefined}
        />
        <TextField label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
        <label className="flex items-center gap-2 pt-7 text-body-s">
          <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
          Default pipeline
        </label>
      </div>
      <LineGrid caption="Stages" cols={cols} rows={rows} blank={blank} errors={errors} onChange={setRows} />
    </DocDialog>
  );
}
