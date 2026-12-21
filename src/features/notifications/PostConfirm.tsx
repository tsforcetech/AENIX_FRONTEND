import { isProblemDetailsError, userMessageFor } from '@/shared/api/problem-details';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { useOpsWrite } from '@/features/ops-shared/ops-ui';

/** A confirmed POST with no form (retry, resend). A 409 is explained in the action's own words. */
export interface PostSpec {
  title: string;
  message: string;
  confirm: string;
  path: string;
  body?: unknown;
  done: string;
  /** What a 409 Conflict means for this action (e.g. "already sent", "already running"). */
  conflict?: string;
  /** Called after success (e.g. to switch to the runs list). */
  onDone?: () => void;
}

export function conflictText(error: unknown, conflict?: string): string {
  if (isProblemDetailsError(error) && error.status === 409 && conflict) {
    const detail = error.problem.detail;
    return detail ? `${conflict} (${detail})` : conflict;
  }
  return userMessageFor(error);
}

export function PostConfirm({
  spec,
  onClose,
  writeKey,
}: {
  spec?: PostSpec;
  onClose: () => void;
  writeKey: readonly unknown[];
}) {
  const write = useOpsWrite(writeKey);
  const toast = useToast();
  const ref = isProblemDetailsError(write.error) ? write.error.correlationId : undefined;
  const close = () => {
    write.reset();
    onClose();
  };
  return (
    <Dialog open={!!spec} onClose={close} title={spec?.title ?? ''} size="sm">
      {spec ? (
        <div className="space-y-4">
          <p className="text-body-s">{spec.message}</p>
          {write.error ? (
            <StatusMessage
              kind="error"
              title={conflictText(write.error, spec.conflict)}
              description={ref ? `Reference for support: ${ref}` : undefined}
            />
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={close}>
              Not now
            </Button>
            <Button
              busy={write.isPending}
              onClick={() =>
                write.mutate(
                  { method: 'post', path: spec.path, body: spec.body },
                  {
                    onSuccess: () => {
                      toast({ title: spec.done });
                      spec.onDone?.();
                      close();
                    },
                  },
                )
              }
            >
              {spec.confirm}
            </Button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
