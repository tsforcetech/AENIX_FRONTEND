import { useNavigate, useParams } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { decisionIcon } from '@/shared/ui/DecisionButton';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { ComboboxField, type ComboOption } from '@/shared/ui/Combobox';
import { DataTable } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { ListPage, optionViews } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { useLookup } from '@/features/master-data/master-api';
import { LineGrid, checkLines, type GridCol, type GridValue } from '@/features/ops-shared/LineGrid';
import { Loadable, Section, d, dt } from '@/features/ops-shared/ops-ui';
import {
  FIN,
  aed,
  useFinCan,
  useFinGet,
  useFinWrite,
  words,
  type FinancialPeriod,
  type FinancialYear,
} from './finance-api';
import { useNames } from './finance-ui';
import {
  ENTRY_TYPES,
  PERM,
  P,
  cents,
  partyKindOf,
  qs,
  type OpeningBatch,
  type OpeningDetail,
} from './accounts-d-api';
import {
  ConfirmDialog,
  Denied,
  FormDialog,
  Money,
  NotPostedNote,
  Problem,
  RowLink,
  SodNote,
  StatusBadge,
  crumbs,
  formGrid,
  nul,
  num,
  useGlAccounts,
  useIsMe,
  type ConfirmSpec,
} from './accounts-d-ui';
import { PrintExportActions } from '@/features/documents/PrintButton';
import { usePrintRowAction } from '@/features/ops-shared/row-print';
import { actionsColumn } from '@/shared/ui/RowActions';
import { EDIT_SEARCH, OpenEditorFromLink } from '@/shared/ui/edit-link';

/**
 * Opening balances (GLE:141-234, OBS): batches of balances brought in from the previous system. Create, edit
 * (PUT — any edit sends the batch back to Draft and clears the approval, OBS:135-163), submit (debits must
 * equal credits, OBS:202), approve (not the preparer, OBS:232) and cancel. `/post` and `/reverse` are FIN-001.
 */
const STATUSES = ['Draft', 'Submitted', 'Approved', 'Posted', 'Reversed', 'Cancelled'];
const EDITABLE = ['Draft', 'Submitted', 'Approved'];
const ref = (b: OpeningBatch) => b.batchNumber || b.draftReference;
const listCrumbs = [...crumbs, { label: 'Opening balances', to: '/finance/opening-balances' }];

function Balanced({ dr, cr }: { dr: unknown; cr: unknown }) {
  const ok = cents(dr) === cents(cr) && cents(dr) > 0;
  return <Badge tone={ok ? 'success' : 'warning'}>{ok ? 'Balanced' : 'Not balanced'}</Badge>;
}

export function OpeningListPage() {
  const can = useFinCan();
  const navigate = useNavigate();
  const allowed = can(PERM.opening.view);
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const q = useFinGet<OpeningBatch[]>(`${P.opening}?${qs({ status })}`, allowed);
  const printAction = usePrintRowAction<OpeningBatch>(
    'OPENING_BALANCE',
    (b) => b.id,
    (b) => ref(b),
  );
  if (!allowed) return <Denied title="Opening balances" />;
  const open = (id: string) => void navigate({ to: '/finance/opening-balances/$id', params: { id } });
  return (
    <>
      <ListPage
        title="Opening balances"
        crumbs={crumbs}
        description="Balances brought in from your previous system. Each batch must balance and be approved by a second person; it reaches the ledger only when posted after accountant sign-off."
        newLabel="New opening balance"
        onNew={can(PERM.opening.prepare) ? () => setCreating(true) : undefined}
        views={optionViews('Opening balances', [
          { value: '', label: 'All statuses' },
          ...STATUSES.map((s) => ({ value: s, label: words(s) })),
        ])}
        view={status}
        onView={(v) => setStatus(v)}
      >
        <DataTable
          caption="Opening balance batches"
          exportName="Opening balances"
          rows={q.data}
          loading={q.isPending}
          error={q.error}
          rowKey={(b) => b.id}
          onRowClick={(b) => open(b.id)}
          emptyTitle="No opening balances yet"
          emptyDescription="Start a batch with the balances from your previous system."
          columns={[
            {
              key: 'ref',
              header: 'Reference',
              cell: (b) => <RowLink to={`/finance/opening-balances/${b.id}`}>{ref(b)}</RowLink>,
            },
            { key: 'date', header: 'Opening date', cell: (b) => b.commencementDate },
            {
              key: 'dr',
              header: 'Debits',
              align: 'right',
              cell: (b) => <Money v={b.totalDebitAed} cur="AED" />,
            },
            {
              key: 'cr',
              header: 'Credits',
              align: 'right',
              cell: (b) => <Money v={b.totalCreditAed} cur="AED" />,
            },
            {
              key: 'bal',
              header: 'Balance',
              cell: (b) => <Balanced dr={b.totalDebitAed} cr={b.totalCreditAed} />,
              hideOnMobile: true,
            },
            { key: 'st', header: 'Status', cell: (b) => <StatusBadge s={b.status} /> },
            actionsColumn<OpeningBatch>(
              (b) => ref(b),
              (b) => [
                { kind: 'open', to: '/finance/opening-balances/$id', params: { id: b.id } },
                // Same rule as the detail page's Edit button.
                EDITABLE.includes(b.status) &&
                  can(PERM.opening.prepare) && {
                    kind: 'edit',
                    to: '/finance/opening-balances/$id',
                    params: { id: b.id },
                    search: EDIT_SEARCH,
                  },
                printAction(b),
              ],
            ),
          ]}
        />
      </ListPage>
      {creating ? (
        <OpeningForm
          onClose={() => setCreating(false)}
          onDone={(id) => {
            setCreating(false);
            if (id) open(id);
          }}
        />
      ) : null}
    </>
  );
}

/** Customers and vendors in one picker: value "c:<id>" or "v:<id>" (the entry type decides which is valid). */
function usePartyOptions(): ComboOption[] {
  const can = useFinCan();
  const c = useLookup('customers', 'id', can('master.customer.view'));
  const v = useLookup('vendors', 'id', can('master.vendor.view'));
  return useMemo(
    () => [
      ...(c.data?.options ?? [])
        .filter((o) => !o.inactive)
        .map((o) => ({ value: `c:${o.value}`, label: `${o.label} (customer)` })),
      ...(v.data?.options ?? [])
        .filter((o) => !o.inactive)
        .map((o) => ({ value: `v:${o.value}`, label: `${o.label} (vendor)` })),
    ],
    [c.data, v.data],
  );
}

/** Create or edit a batch. CreateOpeningBalanceBatchRequest / UpdateOpeningBalanceBatchRequest (GLD:103-120). */
function OpeningForm({
  edit,
  onClose,
  onDone,
}: {
  edit?: OpeningDetail;
  onClose: () => void;
  onDone: (id: string) => void;
}) {
  const w = useFinWrite();
  const can = useFinCan();
  const gl = useGlAccounts();
  const parties = usePartyOptions();
  const currencies = useLookup('currencies', 'isoCode', can('master.reference.view'));
  const curOpts = (currencies.data?.options ?? [])
    .filter((o) => !o.inactive)
    .map((o) => ({ value: o.value, label: o.label }));
  const b = edit?.batch;
  const [h, setH] = useState({
    financialYearId: b?.financialYearId ?? '',
    financialPeriodId: b?.financialPeriodId ?? '',
    commencementDate: b?.commencementDate ?? '',
    offsetGlAccountId: b?.offsetGlAccountId ?? '',
    evidenceReference: b?.evidenceReference ?? '',
    notes: b?.notes ?? '',
  });
  const years = useFinGet<FinancialYear[]>(`${FIN}/financial-years`, can(PERM.ledgerSetup));
  const periods = useFinGet<FinancialPeriod[]>(
    `${FIN}/financial-periods?${qs({ financialYearId: h.financialYearId })}`,
    can(PERM.ledgerSetup) && !!h.financialYearId,
  );
  const accOpts = gl.options((a) => a.isOpeningBalanceEligible !== false);
  const cols: GridCol[] = [
    {
      key: 'entryType',
      label: 'Type',
      kind: 'pick',
      required: true,
      options: ENTRY_TYPES.map((t) => ({ value: t.value, label: t.label })),
      width: '13%',
    },
    { key: 'glAccountId', label: 'Account', kind: 'pick', options: accOpts, required: true, width: '19%' },
    { key: 'party', label: 'Customer / vendor', kind: 'pick', options: parties, width: '16%' },
    {
      key: 'direction',
      label: 'Dr / Cr',
      kind: 'pick',
      required: true,
      options: [
        { value: 'Debit', label: 'Debit' },
        { value: 'Credit', label: 'Credit' },
      ],
      width: '9%',
    },
    { key: 'originalAmount', label: 'Amount', kind: 'number', required: true, width: '10%' },
    { key: 'currencyCode', label: 'Currency', kind: 'pick', options: curOpts, required: true, width: '8%' },
    { key: 'originalReference', label: 'Invoice no.', width: '9%' },
    { key: 'dueDate', label: 'Due date', kind: 'date', width: '9%' },
    { key: 'description', label: 'Note', width: '10%' },
  ];
  const blank: GridValue = {
    entryType: 'GlAccount',
    glAccountId: '',
    party: '',
    direction: 'Debit',
    originalAmount: '',
    currencyCode: 'AED',
    originalReference: '',
    dueDate: '',
    description: '',
  };
  const [rows, setRows] = useState<GridValue[]>(
    edit?.lines.length
      ? edit.lines.map((l) => ({
          entryType: l.entryType,
          glAccountId: l.glAccountId,
          party: l.partyId ? `${partyKindOf(l.entryType) === 'vendor' ? 'v' : 'c'}:${l.partyId}` : '',
          direction: Number(l.debitAed) > 0 ? 'Debit' : 'Credit',
          originalAmount: num(l.originalAmount),
          currencyCode: l.currencyCode,
          originalReference: l.originalReference ?? '',
          dueDate: l.dueDate ?? '',
          description: l.description ?? '',
        }))
      : [{ ...blank }, { ...blank, direction: 'Credit' }],
  );
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));
  const aedOnly = rows.every((r) => !r.currencyCode || r.currencyCode === 'AED');
  const sum = (dir: string) =>
    rows.filter((r) => r.direction === dir).reduce((s, r) => s + cents(r.originalAmount), 0) / 100;
  const dr = sum('Debit');
  const cr = sum('Credit');
  const pickPeriod = (pid: string) => {
    const p = periods.data?.find((x) => x.id === pid);
    setH((o) => ({
      ...o,
      financialPeriodId: pid,
      commencementDate: o.commencementDate || p?.startDate || '',
    }));
  };
  const submit = () => {
    const errs = checkLines(rows, cols, ['originalAmount']);
    rows.forEach((r, i) => {
      if (errs[i]) return;
      const kind = partyKindOf(r.entryType ?? '');
      if (kind && !r.party) errs[i] = `Choose the ${kind} for this line.`;
      else if (kind === 'customer' && !r.party?.startsWith('c:'))
        errs[i] = 'Choose a customer, not a vendor.';
      else if (kind === 'vendor' && !r.party?.startsWith('v:')) errs[i] = 'Choose a vendor, not a customer.';
    });
    setErrors(errs);
    const p = !h.financialYearId
      ? 'Choose the financial year.'
      : !h.financialPeriodId
        ? 'Choose the period.'
        : !h.commencementDate
          ? 'Enter the opening date.'
          : undefined;
    setProblem(p);
    if (p || Object.keys(errs).length) return;
    const body = {
      ...(edit ? { concurrencyStamp: edit.batch.concurrencyStamp } : {}),
      commencementDate: h.commencementDate,
      financialYearId: h.financialYearId,
      financialPeriodId: h.financialPeriodId,
      offsetGlAccountId: nul(h.offsetGlAccountId),
      evidenceReference: nul(h.evidenceReference),
      notes: nul(h.notes),
      lines: rows.map((r) => ({
        entryType: r.entryType,
        glAccountId: r.glAccountId,
        originalAmount: Number(r.originalAmount),
        currencyCode: r.currencyCode || 'AED',
        direction: r.direction,
        partyId: partyKindOf(r.entryType ?? '') ? (r.party ?? '').slice(2) : null,
        originalReference: nul(r.originalReference ?? ''),
        dueDate: nul(r.dueDate ?? ''),
        exchangeRateOverride: null,
        exchangeRateReason: null,
        costCentreId: null,
        description: nul(r.description ?? ''),
        evidenceReference: null,
      })),
    };
    w.mutate(
      edit
        ? { method: 'put', path: `${P.opening}/${encodeURIComponent(edit.batch.id)}`, body }
        : { method: 'post', path: P.opening, body },
      {
        onSuccess: (r) =>
          onDone((r as unknown as OpeningDetail | undefined)?.batch?.id ?? edit?.batch.id ?? ''),
      },
    );
  };
  const off = cents(dr) !== cents(cr);
  return (
    <FormDialog
      open
      onClose={onClose}
      title={edit ? `Edit ${ref(edit.batch)}` : 'New opening balance'}
      description={
        edit && edit.batch.status !== 'Draft'
          ? 'Saving changes sends this batch back to Draft and clears its approval: it must be submitted and approved again.'
          : 'One line per balance. Customer and vendor lines become open invoices or advances when the batch is posted.'
      }
      error={w.error}
      busy={w.isPending}
      submit={edit ? 'Save changes' : 'Create draft'}
      onSubmit={submit}
    >
      <div className={formGrid}>
        <ComboboxField
          label="Financial year"
          required
          options={(years.data ?? []).map((y) => ({ value: y.id, label: `${y.yearCode} · ${y.name}` }))}
          value={h.financialYearId}
          onChange={(v) => setH((o) => ({ ...o, financialYearId: v, financialPeriodId: '' }))}
        />
        <ComboboxField
          label="Period"
          required
          options={(periods.data ?? [])
            .filter((p) => p.status !== 'SoftClosed' && p.status !== 'HardClosed')
            .map((p) => ({
              value: p.id,
              label: `${p.periodCode} · ${p.name}`,
              hint: `${p.startDate} – ${p.endDate}`,
            }))}
          value={h.financialPeriodId}
          onChange={pickPeriod}
          hint={h.financialYearId ? 'Closed periods are not offered.' : 'Choose the year first.'}
        />
        <TextField
          label="Opening date"
          type="date"
          required
          value={h.commencementDate}
          onChange={(e) => set('commencementDate')(e.target.value)}
          hint="Must fall inside the period."
        />
        <ComboboxField
          label="Balancing account"
          options={[{ value: '', label: 'None' }, ...accOpts]}
          value={h.offsetGlAccountId}
          onChange={set('offsetGlAccountId')}
          hint="Optional, for example an opening balance equity account."
        />
        <TextField
          label="Evidence reference"
          value={h.evidenceReference}
          onChange={(e) => set('evidenceReference')(e.target.value)}
          hint="For example the closing trial balance file."
        />
      </div>
      <LineGrid
        caption="Opening balance lines"
        cols={cols}
        rows={rows}
        blank={blank}
        errors={errors}
        onChange={setRows}
      />
      <p className={`text-right text-body-s ${aedOnly && off ? 'text-danger' : 'text-fg-muted'}`}>
        Debits {aed(dr)} · Credits {aed(cr)}
        {aedOnly
          ? off
            ? ` · out of balance by ${aed(Math.abs(dr - cr))} (allowed in a draft, not on submit)`
            : ' · balanced'
          : ' · foreign-currency lines are converted to AED by the server'}
      </p>
      <TextareaField label="Notes" value={h.notes} onChange={(e) => set('notes')(e.target.value)} />
      <Problem text={problem} />
    </FormDialog>
  );
}

export function OpeningPage() {
  const { id } = useParams({ strict: false });
  const can = useFinCan();
  const isMe = useIsMe();
  const toast = useToast();
  const allowed = can(PERM.opening.view);
  const q = useFinGet<OpeningDetail>(`${P.opening}/${encodeURIComponent(String(id ?? ''))}`, allowed);
  const gl = useGlAccounts(allowed);
  const customers = useNames('customers', allowed && can('master.customer.view'));
  const vendors = useNames('vendors', allowed && can('master.vendor.view'));
  const w = useFinWrite();
  const [act, setAct] = useState<ConfirmSpec>();
  const [editing, setEditing] = useState(false);
  if (!allowed) return <Denied title="Opening balance" />;
  return (
    <div className="space-y-5">
      <Loadable q={q}>
        {(det) => {
          const b = det.batch;
          const st = b.status;
          const path = (a: string) => `${P.opening}/${encodeURIComponent(b.id)}/${a}`;
          const body = () => ({ concurrencyStamp: b.concurrencyStamp });
          const balanced = cents(b.totalDebitAed) === cents(b.totalCreditAed) && cents(b.totalDebitAed) > 0;
          const prep = can(PERM.opening.prepare);
          const canEdit = EDITABLE.includes(st) && prep;
          const canSubmit = st === 'Draft' && prep;
          const canApprove = st === 'Submitted' && can(PERM.opening.approve);
          const mine = isMe(b.createdByUserId);
          const canCancel = !['Posted', 'Reversed', 'Cancelled'].includes(st) && prep;
          const unbalancedText = `Debits ${aed(b.totalDebitAed)} and credits ${aed(b.totalCreditAed)} (AED) must be equal and more than zero before the batch can be submitted.`;
          return (
            <>
              <OpenEditorFromLink onOpen={canEdit ? () => setEditing(true) : undefined} />
              <PageHeader
                title={`Opening balance ${ref(b)}`}
                crumbs={listCrumbs}
                meta={<StatusBadge s={st} />}
                actions={
                  <div className="flex flex-wrap gap-2">
                    <PrintExportActions
                      documents={[{ code: 'OPENING_BALANCE', label: 'Opening balance' }]}
                      sourceResourceId={b.id}
                      sourceLabel={ref(b)}
                    />
                    {canEdit ? (
                      <Button variant="secondary" onClick={() => setEditing(true)}>
                        Edit
                      </Button>
                    ) : null}
                    {canSubmit ? (
                      <Button
                        disabled={!balanced}
                        onClick={() =>
                          setAct({
                            title: `Submit ${ref(b)} for approval`,
                            description: 'Another person then approves the batch.',
                            confirm: 'Submit for approval',
                            path: path('submit'),
                            body,
                            done: 'Submitted for approval',
                          })
                        }
                      >
                        Submit
                      </Button>
                    ) : null}
                    {canApprove && !mine ? (
                      <Button
                        icon={decisionIcon('approve')}
                        disabled={!balanced}
                        onClick={() =>
                          setAct({
                            title: `Approve ${ref(b)}`,
                            description:
                              'Approving does not post to the ledger. Posting is done by the accounts team after sign-off.',
                            confirm: 'Approve',
                            path: path('approve'),
                            body,
                            done: 'Approved',
                          })
                        }
                      >
                        Approve
                      </Button>
                    ) : null}
                    {canCancel ? (
                      <Button
                        variant="danger"
                        onClick={() =>
                          setAct({
                            title: `Cancel ${ref(b)}`,
                            description: 'A cancelled batch cannot be used again.',
                            confirm: 'Cancel batch',
                            path: path('cancel'),
                            body,
                            done: 'Cancelled',
                            danger: true,
                          })
                        }
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                }
              />
              {(canSubmit || canApprove) && !balanced ? (
                <StatusMessage
                  kind="error"
                  title="This batch does not balance"
                  description={unbalancedText}
                />
              ) : null}
              {canApprove && mine ? <SodNote /> : null}
              <Card className="p-5">
                <DescriptionList
                  columns={3}
                  items={[
                    { label: 'Opening date', value: b.commencementDate },
                    { label: 'Draft reference', value: b.draftReference },
                    { label: 'Balancing account', value: gl.name(b.offsetGlAccountId) },
                    { label: 'Total debits', value: <Money v={b.totalDebitAed} cur="AED" /> },
                    { label: 'Total credits', value: <Money v={b.totalCreditAed} cur="AED" /> },
                    { label: 'Balance', value: <Balanced dr={b.totalDebitAed} cr={b.totalCreditAed} /> },
                    { label: 'Evidence', value: d(b.evidenceReference) },
                    { label: 'Notes', value: d(b.notes) },
                    // BE-019: reasons the server now keeps.
                    ...(b.cancellationReason
                      ? [{ label: 'Cancellation reason', value: String(b.cancellationReason) }]
                      : []),
                    ...(b.reversalReason
                      ? [{ label: 'Reversal reason', value: String(b.reversalReason) }]
                      : []),
                    { label: 'Created', value: dt(b.createdAtUtc) },
                  ]}
                />
              </Card>
              <Section title={`Lines (${det.lines.length})`}>
                <Card>
                  <DataTable
                    caption="Opening balance lines"
                    rows={det.lines}
                    rowKey={(l) => l.id}
                    emptyTitle="No lines"
                    columns={[
                      { key: 'n', header: '#', cell: (l) => l.lineNumber },
                      {
                        key: 't',
                        header: 'Type',
                        cell: (l) =>
                          ENTRY_TYPES.find((t) => t.value === l.entryType)?.label ?? words(l.entryType),
                      },
                      { key: 'a', header: 'Account', cell: (l) => gl.name(l.glAccountId) },
                      {
                        key: 'p',
                        header: 'Customer / vendor',
                        cell: (l) =>
                          l.partyId
                            ? partyKindOf(l.entryType) === 'vendor'
                              ? vendors(l.partyId)
                              : customers(l.partyId)
                            : '—',
                        hideOnMobile: true,
                      },
                      {
                        key: 'r',
                        header: 'Invoice no.',
                        cell: (l) => d(l.originalReference),
                        hideOnMobile: true,
                      },
                      { key: 'due', header: 'Due', cell: (l) => d(l.dueDate), hideOnMobile: true },
                      {
                        key: 'amt',
                        header: 'Amount',
                        align: 'right',
                        cell: (l) => <Money v={l.originalAmount} cur={l.currencyCode} />,
                      },
                      {
                        key: 'dr',
                        header: 'Debit (AED)',
                        align: 'right',
                        cell: (l) => (Number(l.debitAed) ? aed(l.debitAed) : ''),
                      },
                      {
                        key: 'cr',
                        header: 'Credit (AED)',
                        align: 'right',
                        cell: (l) => (Number(l.creditAed) ? aed(l.creditAed) : ''),
                      },
                    ]}
                  />
                </Card>
              </Section>
              <NotPostedNote what="This screen prepares, approves and cancels opening balances." />
              <ConfirmDialog spec={act} onClose={() => setAct(undefined)} write={w} />
              {editing ? (
                <OpeningForm
                  edit={det}
                  onClose={() => setEditing(false)}
                  onDone={() => {
                    setEditing(false);
                    toast({
                      title: st === 'Draft' ? 'Changes saved' : 'Changes saved — the batch is back in Draft',
                    });
                  }}
                />
              ) : null}
            </>
          );
        }}
      </Loadable>
    </div>
  );
}
