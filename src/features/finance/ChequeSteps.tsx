import { useState, type ReactNode } from 'react';
import { Button } from '@/shared/ui/Button';
import { ComboboxField } from '@/shared/ui/Combobox';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import { today } from '@/features/commercial/commercial-api';
import { useFinCan, useFinWrite } from './finance-api';
import { P, type Cheque } from './accounts-d-api';
import { Problem, nul, useCompanyBanks } from './accounts-d-ui';
import {
  GAP_PERM,
  ISSUED_HANDOVER_FROM,
  ISSUED_PRESENT_FROM,
  RECEIVED_CUSTODY_FROM,
  RECEIVED_PRESENT_FROM,
  canStep,
} from './gap-b-api';

/**
 * GAP-B cheque steps that only change status and add a history event (no journal): received cheque custody
 * and presentation to the bank, issued cheque hand-over and presentation. Clear, bounce, replace and cancel
 * post to the ledger and stay unavailable (FIN-001).
 */
type Step = 'custody' | 'present' | 'handover' | 'ipresent';

function StepDialog({
  open,
  title,
  description,
  submit,
  busy,
  error,
  problem,
  onClose,
  onSubmit,
  children,
}: {
  open: boolean;
  title: string;
  description: string;
  submit: string;
  busy: boolean;
  error: unknown;
  problem?: string;
  onClose: () => void;
  onSubmit: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description} variant="center">
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) onSubmit();
        }}
      >
        {children}
        <Problem text={problem} />
        {error ? <ErrorNote error={error} /> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Back
          </Button>
          <Button type="submit" busy={busy}>
            {submit}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function ChequeSteps({ cheque, side }: { cheque: Cheque; side: 'received' | 'issued' }) {
  const can = useFinCan();
  const w = useFinWrite();
  const toast = useToast();
  const banks = useCompanyBanks(side === 'received');
  const [step, setStep] = useState<Step>();
  const [f, setF] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string>();
  const set = (k: string) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const open = (s: Step) => {
    w.reset();
    setProblem(undefined);
    setF(
      s === 'custody'
        ? { custodyLocation: cheque.custodyLocation ?? '', notes: '' }
        : s === 'present'
          ? {
              depositBankAccountId: '',
              presentationDate: today(),
              depositReference: '',
              evidenceReference: '',
            }
          : s === 'handover'
            ? {
                eventDate: today(),
                handoverRecipient: cheque.payeeName ?? '',
                custodyLocation: '',
                evidenceReference: '',
                notes: '',
                supplier: 'yes',
              }
            : { presentationDate: today(), presentationReference: '', evidenceReference: '' },
    );
    setStep(s);
  };
  const close = () => {
    w.reset();
    setStep(undefined);
  };
  const base = `${side === 'received' ? P.receivedCheques : P.issuedCheques}/${encodeURIComponent(cheque.id)}`;
  const send = (sub: string, body: Record<string, unknown>, done: string) =>
    w.mutate(
      {
        method: 'post',
        path: `${base}/${sub}`,
        body: { concurrencyStamp: cheque.concurrencyStamp ?? '', ...body },
      },
      {
        onSuccess: () => {
          toast({ title: done });
          setStep(undefined);
        },
      },
    );
  const v = (k: string) => (f[k] ?? '').trim();
  const need = (msg: string, ...keys: string[]) => {
    const missing = keys.some((k) => !v(k));
    setProblem(missing ? msg : undefined);
    return !missing;
  };
  const bankOptions = banks.options.filter((o) => {
    const b = banks.get(o.value);
    return !b?.currencyCode || b.currencyCode === cheque.currencyCode;
  });

  const actions =
    side === 'received'
      ? [
          can(GAP_PERM.receivedCustody) && canStep(RECEIVED_CUSTODY_FROM, cheque.status) ? (
            <Button key="c" variant="secondary" onClick={() => open('custody')}>
              Move custody
            </Button>
          ) : null,
          can(GAP_PERM.receivedPresent) && canStep(RECEIVED_PRESENT_FROM, cheque.status) ? (
            <Button key="p" variant="secondary" onClick={() => open('present')}>
              Present to bank
            </Button>
          ) : null,
        ]
      : [
          can(GAP_PERM.issuedHandover) && canStep(ISSUED_HANDOVER_FROM, cheque.status) ? (
            <Button key="h" variant="secondary" onClick={() => open('handover')}>
              Hand over
            </Button>
          ) : null,
          can(GAP_PERM.issuedPresent) && canStep(ISSUED_PRESENT_FROM, cheque.status) ? (
            <Button key="p" variant="secondary" onClick={() => open('ipresent')}>
              Mark presented
            </Button>
          ) : null,
        ];
  if (!actions.some(Boolean)) return null;
  const common = { busy: w.isPending, error: w.error, problem, onClose: close };
  return (
    <>
      {actions}
      <StepDialog
        {...common}
        open={step === 'custody'}
        title="Move custody"
        description="Record where the cheque is kept now. Nothing is posted."
        submit="Save custody"
        onSubmit={() =>
          need('Give the custody location.', 'custodyLocation') &&
          send(
            'custody',
            { custodyLocation: v('custodyLocation'), notes: nul(f.notes ?? '') },
            'Custody recorded',
          )
        }
      >
        <TextField
          label="Kept at"
          required
          value={f.custodyLocation ?? ''}
          onChange={(e) => set('custodyLocation')(e.target.value)}
        />
        <TextareaField
          label="Note (optional)"
          value={f.notes ?? ''}
          onChange={(e) => set('notes')(e.target.value)}
        />
      </StepDialog>
      <StepDialog
        {...common}
        open={step === 'present'}
        title="Present to bank"
        description="Record that the cheque was deposited for collection. It is cleared or bounced later; this step posts nothing."
        submit="Record presentation"
        onSubmit={() =>
          need(
            'Choose the bank account, the date and the deposit reference.',
            'depositBankAccountId',
            'presentationDate',
            'depositReference',
          ) &&
          send(
            'present',
            {
              depositBankAccountId: v('depositBankAccountId'),
              presentationDate: v('presentationDate'),
              depositReference: v('depositReference'),
              evidenceReference: nul(f.evidenceReference ?? ''),
            },
            'Presentation recorded',
          )
        }
      >
        <ComboboxField
          label="Deposited into"
          required
          options={bankOptions}
          value={f.depositBankAccountId ?? ''}
          onChange={set('depositBankAccountId')}
          hint={`Accounts in ${cheque.currencyCode}`}
        />
        <TextField
          label="Presented on"
          type="date"
          required
          value={f.presentationDate ?? ''}
          onChange={(e) => set('presentationDate')(e.target.value)}
        />
        <TextField
          label="Deposit reference"
          required
          value={f.depositReference ?? ''}
          onChange={(e) => set('depositReference')(e.target.value)}
        />
        <TextField
          label="Evidence reference (optional)"
          value={f.evidenceReference ?? ''}
          onChange={(e) => set('evidenceReference')(e.target.value)}
        />
      </StepDialog>
      <StepDialog
        {...common}
        open={step === 'handover'}
        title="Hand over cheque"
        description="Record that the cheque went to the supplier, or moved to another custodian. Nothing is posted."
        submit="Record hand-over"
        onSubmit={() =>
          need('Give the date.', 'eventDate') &&
          send(
            'handover',
            {
              eventDate: v('eventDate'),
              isSupplierHandover: f.supplier === 'yes',
              handoverRecipient: nul(f.handoverRecipient ?? ''),
              custodyLocation: nul(f.custodyLocation ?? ''),
              evidenceReference: nul(f.evidenceReference ?? ''),
              notes: nul(f.notes ?? ''),
            },
            'Hand-over recorded',
          )
        }
      >
        <label className="flex items-center gap-2 text-body-s">
          <input
            type="checkbox"
            checked={f.supplier === 'yes'}
            onChange={(e) => set('supplier')(e.target.checked ? 'yes' : 'no')}
          />
          Handed to the supplier (otherwise a custody move)
        </label>
        <TextField
          label="Date"
          type="date"
          required
          value={f.eventDate ?? ''}
          onChange={(e) => set('eventDate')(e.target.value)}
        />
        <TextField
          label="Received by (optional)"
          value={f.handoverRecipient ?? ''}
          onChange={(e) => set('handoverRecipient')(e.target.value)}
        />
        <TextField
          label="Kept at (optional)"
          value={f.custodyLocation ?? ''}
          onChange={(e) => set('custodyLocation')(e.target.value)}
        />
        <TextField
          label="Evidence reference (optional)"
          value={f.evidenceReference ?? ''}
          onChange={(e) => set('evidenceReference')(e.target.value)}
        />
      </StepDialog>
      <StepDialog
        {...common}
        open={step === 'ipresent'}
        title="Mark presented"
        description="Record that the supplier presented the cheque to the bank. Clearing posts later; this step posts nothing."
        submit="Record presentation"
        onSubmit={() =>
          need('Give the date.', 'presentationDate') &&
          send(
            'present',
            {
              presentationDate: v('presentationDate'),
              presentationReference: nul(f.presentationReference ?? ''),
              evidenceReference: nul(f.evidenceReference ?? ''),
            },
            'Presentation recorded',
          )
        }
      >
        <TextField
          label="Presented on"
          type="date"
          required
          value={f.presentationDate ?? ''}
          onChange={(e) => set('presentationDate')(e.target.value)}
        />
        <TextField
          label="Bank reference (optional)"
          value={f.presentationReference ?? ''}
          onChange={(e) => set('presentationReference')(e.target.value)}
        />
        <TextField
          label="Evidence reference (optional)"
          value={f.evidenceReference ?? ''}
          onChange={(e) => set('evidenceReference')(e.target.value)}
        />
      </StepDialog>
    </>
  );
}
