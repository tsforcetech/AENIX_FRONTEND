import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';
import { ListPage } from '@/shared/ui/ListPage';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { d, dt } from '@/features/ops-shared/ops-ui';
import { useFinCan, useFinGet, useFinWrite } from './finance-api';
import { useNames } from './finance-ui';
import { PERM, P, qs, type VendorBank } from './accounts-d-api';
import {
  ConfirmDialog,
  Denied,
  FormDialog,
  Problem,
  crumbs,
  formGrid,
  nul,
  useIsMe,
  type ConfirmSpec,
} from './accounts-d-ui';
import { actionsColumn } from '@/shared/ui/RowActions';

/**
 * Vendor bank accounts (VSE:18-68, VBP): list, add, change, verify (maker-checker: neither the creator nor the
 * last editor may verify, VBP:226-228) and deactivate. There is no GET by id, so the screens work from the list
 * row. Banks have no list endpoint, so the bank is typed by name and `bankId` is sent as null (API-ISS-020).
 * Nothing here posts.
 */
const CURRENCY = { resource: 'currencies', value: 'isoCode' } as const;

function VerifiedBadge({ b }: { b: VendorBank }) {
  if (!b.isActive) return <Badge tone="neutral">Inactive</Badge>;
  return b.isVerified ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Not verified</Badge>;
}

const label = (b: VendorBank) => `${b.bankName} ${b.maskedAccountNumber}`;

/** POST vendor-bank-accounts/{id}/deactivate with a reason — confirmed (list row and account dialog). */
const deactivateSpec = (b: VendorBank, onDone?: () => void): ConfirmSpec => ({
  title: `Deactivate ${label(b)}`,
  description:
    'The account can no longer be used for payments. This cannot be undone; add the account again if needed.',
  confirm: 'Deactivate',
  path: `${P.vendorBanks}/${encodeURIComponent(b.id)}/deactivate`,
  body: (reason) => ({ concurrencyStamp: b.concurrencyStamp, reason }),
  done: 'Bank account deactivated',
  danger: true,
  reason: 'required',
  onDone,
});

export function VendorBankAccountsPage() {
  const can = useFinCan();
  const allowed = can(PERM.vendorBank.view);
  const [vendorId, setVendorId] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [form, setForm] = useState<{ edit?: VendorBank } | undefined>();
  const [openId, setOpenId] = useState<string>();
  const [act, setAct] = useState<ConfirmSpec>();
  const w = useFinWrite();
  const vendorName = useNames('vendors', allowed);
  const q = useFinGet<VendorBank[]>(
    `${P.vendorBanks}?${qs({ vendorId, activeOnly: showInactive ? 'false' : '' })}`,
    allowed,
  );
  if (!allowed) return <Denied title="Vendor bank accounts" />;
  const current = q.data?.find((b) => b.id === openId);
  return (
    <>
      <ListPage
        title="Vendor bank accounts"
        crumbs={crumbs}
        description="Bank details used to pay vendors. A new or changed account must be verified by a second person before it can be the vendor's default."
        actions={
          can(PERM.vendorBank.manage) ? <Button onClick={() => setForm({})}>Add bank account</Button> : null
        }
      >
        <Card className="grid items-end gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
          <LookupPick
            label="Vendor"
            spec={{ resource: 'vendors', value: 'id' }}
            value={vendorId}
            onChange={setVendorId}
            allLabel="All vendors"
          />
          <label className="flex h-10 items-center gap-2 text-body-s">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
            />
            Include inactive accounts
          </label>
        </Card>
        <DataTable
          caption="Vendor bank accounts"
          rows={q.data}
          loading={q.isPending}
          error={q.error}
          rowKey={(b) => b.id}
          onRowClick={(b) => setOpenId(b.id)}
          emptyTitle="No vendor bank accounts"
          emptyDescription="Add the bank details a vendor gave you; another person then verifies them."
          columns={[
            {
              key: 'v',
              header: 'Vendor',
              cell: (b) => (
                <button
                  type="button"
                  className="text-left font-medium text-brand hover:underline"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenId(b.id);
                  }}
                >
                  {vendorName(b.vendorId)}
                </button>
              ),
            },
            { key: 'b', header: 'Bank', cell: (b) => b.bankName },
            { key: 'h', header: 'Account holder', cell: (b) => b.accountHolderName, hideOnMobile: true },
            {
              key: 'n',
              header: 'Account',
              cell: (b) => <span className="tabular-nums">{b.maskedAccountNumber}</span>,
            },
            { key: 'c', header: 'Currency', cell: (b) => b.currencyCode, hideOnMobile: true },
            {
              key: 's',
              header: 'Status',
              cell: (b) => (
                <span className="flex flex-wrap gap-1">
                  <VerifiedBadge b={b} />
                  {b.isDefault ? <Badge tone="brand">Default</Badge> : null}
                </span>
              ),
            },
            actionsColumn<VendorBank>(
              (b) => label(b),
              (b) => {
                // Same rule as the account dialog: active accounts, finance vendor-bank manage permission.
                const mayManage = b.isActive && can(PERM.vendorBank.manage);
                return [
                  { kind: 'open', onClick: () => setOpenId(b.id) },
                  mayManage && { kind: 'edit', onClick: () => setForm({ edit: b }) },
                  mayManage && { kind: 'deactivate', onClick: () => setAct(deactivateSpec(b)) },
                ];
              },
            ),
          ]}
        />
      </ListPage>
      {current ? (
        <AccountDialog
          b={current}
          vendor={vendorName(current.vendorId)}
          onClose={() => setOpenId(undefined)}
          onEdit={() => {
            setOpenId(undefined);
            setForm({ edit: current });
          }}
        />
      ) : null}
      {form ? <BankForm edit={form.edit} onClose={() => setForm(undefined)} /> : null}
      <ConfirmDialog spec={act} onClose={() => setAct(undefined)} write={w} />
    </>
  );
}

/** One account: details and the actions this user may take. */
function AccountDialog({
  b,
  vendor,
  onClose,
  onEdit,
}: {
  b: VendorBank;
  vendor: string;
  onClose: () => void;
  onEdit: () => void;
}) {
  const can = useFinCan();
  const isMe = useIsMe();
  const w = useFinWrite();
  const [act, setAct] = useState<ConfirmSpec>();
  const [verifying, setVerifying] = useState(false);
  const maker = isMe(b.createdByUserId, b.updatedByUserId);
  const mayVerify = b.isActive && can(PERM.vendorBank.verify);
  const mayManage = b.isActive && can(PERM.vendorBank.manage);
  return (
    <>
      <Dialog open={!act && !verifying} onClose={onClose} title={`${vendor} — ${label(b)}`} size="lg">
        <div className="space-y-4">
          <DescriptionList
            columns={2}
            items={[
              { label: 'Bank', value: b.bankName },
              { label: 'Account holder', value: b.accountHolderName },
              { label: 'Account number', value: b.maskedAccountNumber },
              { label: 'IBAN', value: d(b.ibanMasked) },
              { label: 'SWIFT / BIC', value: d(b.swiftBic) },
              { label: 'Currency', value: b.currencyCode },
              { label: 'Status', value: <VerifiedBadge b={b} /> },
              { label: 'Default for payments', value: b.isDefault ? 'Yes' : 'No' },
              { label: 'Verification evidence', value: d(b.verificationEvidenceRef) },
              { label: 'Verified', value: dt(b.verifiedAtUtc) },
            ]}
          />
          {mayVerify && maker ? (
            <StatusMessage
              kind="empty"
              title="Another person must verify this account"
              description="You added or last changed these bank details, so you cannot verify them (segregation of duties)."
            />
          ) : null}
          <div className="flex flex-wrap justify-end gap-2 border-t border-border-subtle pt-4">
            {mayManage ? (
              <Button variant="secondary" onClick={onEdit}>
                Change details
              </Button>
            ) : null}
            {mayVerify && !maker ? (
              <Button onClick={() => setVerifying(true)}>{b.isVerified ? 'Verification…' : 'Verify'}</Button>
            ) : null}
            {mayManage ? (
              <Button variant="danger" onClick={() => setAct(deactivateSpec(b, onClose))}>
                Deactivate
              </Button>
            ) : null}
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </Dialog>
      <ConfirmDialog spec={act} onClose={() => setAct(undefined)} write={w} />
      {verifying ? <VerifyForm b={b} onClose={() => setVerifying(false)} onDone={onClose} /> : null}
    </>
  );
}

/** VerifyVendorBankAccountRequest (VSD:31-35). */
function VerifyForm({ b, onClose, onDone }: { b: VendorBank; onClose: () => void; onDone: () => void }) {
  const w = useFinWrite();
  const toast = useToast();
  const [h, setH] = useState({ isVerified: true, evidenceReference: '', setAsDefault: false });
  const [problem, setProblem] = useState<string>();
  const submit = () => {
    const p = h.isVerified && !h.evidenceReference.trim() ? 'Enter how you checked the details.' : undefined;
    setProblem(p);
    if (p) return;
    w.mutate(
      {
        method: 'post',
        path: `${P.vendorBanks}/${encodeURIComponent(b.id)}/verify`,
        body: {
          concurrencyStamp: b.concurrencyStamp,
          isVerified: h.isVerified,
          evidenceReference: nul(h.evidenceReference),
          setAsDefault: h.isVerified ? h.setAsDefault : null,
        },
      },
      {
        onSuccess: () => {
          toast({ title: h.isVerified ? 'Bank account verified' : 'Verification removed' });
          onClose();
          onDone();
        },
      },
    );
  };
  return (
    <FormDialog
      open
      size="md"
      onClose={onClose}
      title={`Verify ${label(b)}`}
      description="Confirm the details with the vendor through a trusted channel (for example a call-back to a known number) before verifying."
      error={w.error}
      busy={w.isPending}
      submit={h.isVerified ? 'Verify account' : 'Remove verification'}
      onSubmit={submit}
    >
      {b.isVerified ? (
        <label className="flex items-center gap-2 text-body-s">
          <input
            type="checkbox"
            checked={!h.isVerified}
            onChange={(e) => setH((o) => ({ ...o, isVerified: !e.target.checked }))}
          />
          Remove the verification instead (also removes it as default)
        </label>
      ) : null}
      {h.isVerified ? (
        <>
          <TextField
            label="How it was checked"
            required
            value={h.evidenceReference}
            onChange={(e) => setH((o) => ({ ...o, evidenceReference: e.target.value }))}
            hint="For example: call-back to finance manager, 12 Dec, ref CB-112."
          />
          <label className="flex items-center gap-2 text-body-s">
            <input
              type="checkbox"
              checked={h.setAsDefault}
              onChange={(e) => setH((o) => ({ ...o, setAsDefault: e.target.checked }))}
            />
            Make this the vendor&apos;s default account for payments
          </label>
        </>
      ) : null}
      <Problem text={problem} />
    </FormDialog>
  );
}

/** CreateVendorBankAccountRequest / UpdateVendorBankAccountRequest (VSD:9-29). */
function BankForm({ edit, onClose }: { edit?: VendorBank; onClose: () => void }) {
  const w = useFinWrite();
  const toast = useToast();
  const [h, setH] = useState({
    vendorId: edit?.vendorId ?? '',
    bankName: edit?.bankName ?? '',
    accountHolderName: edit?.accountHolderName ?? '',
    maskedAccountNumber: edit?.maskedAccountNumber ?? '',
    ibanMasked: edit?.ibanMasked ?? '',
    swiftBic: edit?.swiftBic ?? '',
    currencyCode: edit?.currencyCode ?? 'AED',
  });
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));
  const material =
    !!edit &&
    (
      [
        'bankName',
        'accountHolderName',
        'maskedAccountNumber',
        'ibanMasked',
        'swiftBic',
        'currencyCode',
      ] as const
    ).some((k) => (h[k] || '').trim() !== String(edit[k] ?? '').trim());
  const submit = () => {
    const p = !h.vendorId
      ? 'Choose the vendor.'
      : !h.bankName.trim()
        ? 'Enter the bank name.'
        : !h.accountHolderName.trim()
          ? 'Enter the account holder.'
          : !h.maskedAccountNumber.trim()
            ? 'Enter the account number (masked).'
            : undefined;
    setProblem(p);
    if (p) return;
    const fields = {
      bankName: h.bankName.trim(),
      accountHolderName: h.accountHolderName.trim(),
      maskedAccountNumber: h.maskedAccountNumber.trim(),
      ibanMasked: nul(h.ibanMasked),
      swiftBic: nul(h.swiftBic),
      currencyCode: h.currencyCode || 'AED',
      // A new or materially changed account is unverified, and only a verified account can be default (VBP:31, 160).
      isDefault: edit && !material ? edit.isDefault : false,
      bankId: edit?.bankId ?? null,
    };
    w.mutate(
      edit
        ? {
            method: 'put',
            path: `${P.vendorBanks}/${encodeURIComponent(edit.id)}`,
            body: { concurrencyStamp: edit.concurrencyStamp, ...fields },
          }
        : { method: 'post', path: P.vendorBanks, body: { vendorId: h.vendorId, ...fields } },
      {
        onSuccess: () => {
          toast({
            title: edit ? 'Bank account updated' : 'Bank account added — another person must verify it',
          });
          onClose();
        },
      },
    );
  };
  return (
    <FormDialog
      open
      size="lg"
      onClose={onClose}
      title={edit ? `Change ${label(edit)}` : 'Add a vendor bank account'}
      description={
        edit
          ? 'Changing the bank, holder, number, IBAN, SWIFT or currency removes the verification: a second person must verify the account again.'
          : 'Store only the masked number (for example ****4321). A second person verifies the account before payments can use it as default.'
      }
      error={w.error}
      busy={w.isPending}
      submit={edit ? 'Save changes' : 'Add account'}
      onSubmit={submit}
    >
      <div className={formGrid.replace('lg:grid-cols-3', '')}>
        {edit ? null : (
          <LookupPick
            label="Vendor"
            required
            spec={{ resource: 'vendors', value: 'id' }}
            value={h.vendorId}
            onChange={set('vendorId')}
          />
        )}
        <TextField
          label="Bank name"
          required
          value={h.bankName}
          onChange={(e) => set('bankName')(e.target.value)}
        />
        <TextField
          label="Account holder"
          required
          value={h.accountHolderName}
          onChange={(e) => set('accountHolderName')(e.target.value)}
        />
        <TextField
          label="Account number (masked)"
          required
          value={h.maskedAccountNumber}
          onChange={(e) => set('maskedAccountNumber')(e.target.value)}
          hint="For example ****4321."
        />
        <TextField
          label="IBAN (masked)"
          value={h.ibanMasked}
          onChange={(e) => set('ibanMasked')(e.target.value)}
        />
        <TextField label="SWIFT / BIC" value={h.swiftBic} onChange={(e) => set('swiftBic')(e.target.value)} />
        <LookupPick
          label="Currency"
          required
          spec={CURRENCY}
          value={h.currencyCode}
          onChange={set('currencyCode')}
        />
      </div>
      {material && edit?.isVerified ? (
        <p role="note" className="text-body-s text-warning">
          These changes remove the verification{edit.isDefault ? ' and the default flag' : ''}.
        </p>
      ) : null}
      <Problem text={problem} />
    </FormDialog>
  );
}
