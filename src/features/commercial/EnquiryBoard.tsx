import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import { ArrowRightLeft, GripVertical } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import { useToast } from '@/shared/ui/Toast';
import { comPath, day, useComWrite, type Enquiry, type Pipeline } from './commercial-api';
import { MoveStageDialog } from './EnquiryPage';

const party = (e: Enquiry) =>
  e.customerName ??
  e.customerCode ??
  (e.isProspect ? `${e.prospectName ?? e.companyName ?? 'Prospect'} (prospect)` : '—');

/** Pipelines as tabs across the top of the board: one click, every available pipeline visible. */
export function PipelineTabs({
  pipelines,
  value,
  onChange,
}: {
  pipelines: Pipeline[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div role="group" aria-label="Pipeline" className="flex flex-wrap items-center gap-2">
      <span className="text-body-s font-medium text-fg-muted">Pipeline</span>
      {pipelines.map((p) => {
        const on = p.pipeline.id === value;
        return (
          <button
            key={p.pipeline.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(p.pipeline.id)}
            className={clsx(
              'rounded-full px-3 py-1.5 text-body-s font-medium ring-1 transition-colors',
              on
                ? 'bg-primary text-primary-fg ring-primary'
                : 'bg-surface text-fg ring-border hover:bg-surface-muted',
            )}
          >
            {p.pipeline.name}
            {p.pipeline.isDefault ? <span className="sr-only"> (default)</span> : null}
          </button>
        );
      })}
    </div>
  );
}

const MIME = 'application/x-aenix-enquiry';

/**
 * Kanban board for one pipeline (OP002.02). Drag a card to another column to move its stage
 * (POST /enquiries/{id}/stage-transition, same body as the detail page's Move stage). Won and Lost
 * open the Move stage form first (Lost needs a reason, Won needs a customer). One click on a card opens
 * the enquiry; the Move button on each card is the keyboard way to change stage.
 */
export function EnquiryBoard({
  pipeline,
  items,
  canMove,
}: {
  pipeline: Pipeline;
  items: Enquiry[];
  canMove: boolean;
}) {
  const write = useComWrite();
  const toast = useToast();
  const [over, setOver] = useState<string>();
  const [dragging, setDragging] = useState<string>();
  const [moving, setMoving] = useState<{ enquiry: Enquiry; stageId: string }>();
  const stages = [...pipeline.stages]
    .filter((s) => s.isActive)
    .sort((a, b) => a.displayOrder - b.displayOrder);

  const move = (e: Enquiry, stageId: string) => {
    const stage = stages.find((s) => s.id === stageId);
    if (!stage || e.currentStageId === stageId) return;
    if (stage.stageType === 'Won' || stage.stageType === 'Lost') {
      setMoving({ enquiry: e, stageId });
      return;
    }
    write.mutate(
      {
        method: 'post',
        path: comPath('enquiries', e.id, '/stage-transition'),
        body: {
          targetStageId: stage.id,
          lostReasonCode: null,
          lostReasonNotes: null,
          notes: null,
          evidenceJson: null,
          concurrencyStamp: e.concurrencyStamp,
        },
      },
      {
        onSuccess: () => toast({ title: `${e.enquiryNumber} moved to ${stage.stageName}` }),
        onError: (err) =>
          toast({
            title: `${e.enquiryNumber} could not be moved: ${err instanceof Error ? err.message : 'try again'}`,
          }),
      },
    );
  };

  const drop = (ev: DragEvent, stageId: string) => {
    ev.preventDefault();
    setOver(undefined);
    setDragging(undefined);
    const id = ev.dataTransfer.getData(MIME);
    const e = items.find((x) => x.id === id);
    if (e) move(e, stageId);
  };

  return (
    <>
      <div className="flex gap-3 overflow-x-auto pb-2" aria-busy={write.isPending || undefined}>
        {stages.map((s) => {
          const cards = items.filter((e) => e.currentStageId === s.id);
          const tone =
            s.stageType === 'Won'
              ? 'border-t-success'
              : s.stageType === 'Lost'
                ? 'border-t-danger'
                : 'border-t-brand';
          return (
            <section
              key={s.id}
              aria-label={`${s.stageName} stage`}
              onDragOver={
                canMove
                  ? (ev) => {
                      if (!ev.dataTransfer.types.includes(MIME)) return;
                      ev.preventDefault();
                      ev.dataTransfer.dropEffect = 'move';
                      if (over !== s.id) setOver(s.id);
                    }
                  : undefined
              }
              onDragLeave={(ev) => {
                if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setOver(undefined);
              }}
              onDrop={canMove ? (ev) => drop(ev, s.id) : undefined}
              className={clsx(
                'flex min-h-64 w-72 shrink-0 flex-col rounded-xl border border-t-4 border-border-subtle bg-surface-muted p-2 transition-colors',
                tone,
                over === s.id && 'bg-brand-subtle ring-2 ring-brand',
              )}
            >
              <h2 className="mb-2 flex items-center justify-between gap-2 px-1 text-body-s font-semibold">
                <span className="truncate">{s.stageName}</span>
                <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-caption text-fg-muted ring-1 ring-border-subtle">
                  {cards.length} · {s.probability}%
                </span>
              </h2>
              <ul className="flex-1 space-y-2">
                {cards.map((e) => (
                  <li
                    key={e.id}
                    draggable={canMove}
                    onDragStart={(ev) => {
                      ev.dataTransfer.setData(MIME, e.id);
                      ev.dataTransfer.effectAllowed = 'move';
                      setDragging(e.id);
                    }}
                    onDragEnd={() => {
                      setDragging(undefined);
                      setOver(undefined);
                    }}
                    className={clsx(
                      'group relative rounded-lg border border-border-subtle bg-surface p-3 text-body-s shadow-sm transition-shadow hover:shadow-md',
                      canMove && 'cursor-grab active:cursor-grabbing',
                      dragging === e.id && 'opacity-50',
                    )}
                  >
                    {canMove ? (
                      <GripVertical
                        aria-hidden="true"
                        className="absolute top-3 right-2 size-4 text-fg-muted opacity-0 group-hover:opacity-100"
                      />
                    ) : null}
                    {/* The whole card opens the enquiry in one click (stretched link). */}
                    <Link
                      to="/crm/enquiries/$id"
                      params={{ id: e.id }}
                      draggable={false}
                      className="font-medium text-brand after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-fg"
                    >
                      {e.enquiryNumber}
                    </Link>
                    <p className="mt-0.5 line-clamp-2 text-fg">{e.subject}</p>
                    <p className="mt-1 truncate text-caption text-fg-muted">{party(e)}</p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-caption text-fg-muted">
                        {e.nextFollowUpDate ? `Follow up ${day(e.nextFollowUpDate)}` : day(e.enquiryDate)}
                      </span>
                      {canMove ? (
                        <button
                          type="button"
                          aria-label={`Move ${e.enquiryNumber} to another stage`}
                          onClick={() => setMoving({ enquiry: e, stageId: '' })}
                          className="relative z-10 inline-flex size-7 items-center justify-center rounded-md text-fg-muted hover:bg-surface-muted hover:text-fg"
                        >
                          <ArrowRightLeft aria-hidden="true" className="size-4" />
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
                {cards.length === 0 ? (
                  <li className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-caption text-fg-muted">
                    {canMove ? 'Drag an enquiry here' : 'No enquiries'}
                  </li>
                ) : null}
              </ul>
            </section>
          );
        })}
      </div>
      {moving ? (
        <MoveStageDialog
          enquiry={moving.enquiry}
          pipeline={pipeline}
          initialStageId={moving.stageId}
          onClose={() => setMoving(undefined)}
        />
      ) : null}
    </>
  );
}
