/**
 * BE-011 (FinanceCoreServices.UpdateFinancialPeriodStatusAsync): a period can only be hard closed when
 * the payables, receivables and general ledger controls are all closed; the server answers 400 otherwise.
 * An empty control follows the status (closed for a close), so only an explicit "Open" is refused.
 */
const CONTROLS: [string, string][] = [
  ['apControlStatus', 'payables'],
  ['arControlStatus', 'receivables'],
  ['glControlStatus', 'general ledger'],
];

export function hardCloseProblem(body: Record<string, unknown>): string | undefined {
  if (body.status !== 'HardClosed') return undefined;
  const open = CONTROLS.filter(([k]) => body[k] === 'Open').map(([, label]) => label);
  if (!open.length) return undefined;
  return `A hard close needs every control closed. Close the ${open.join(', ')} control${open.length > 1 ? 's' : ''} first, or leave ${open.length > 1 ? 'them' : 'it'} empty.`;
}
