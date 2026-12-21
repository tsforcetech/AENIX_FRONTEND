import { describe, expect, it } from 'vitest';
import {
  RELEASE_SENTENCE,
  STANDARD_DOCUMENTS,
  emptyProposal,
  fromText,
  parseTerms,
  toRemarks,
  toText,
  withStandard,
  type Proposal,
} from './proposal-format';

/** Only ticked items are saved: compare what would be saved. */
const saved = (p: Proposal): Proposal => ({
  ...p,
  inclusions: p.inclusions.filter((x) => x.on),
  exclusions: p.exclusions.filter((x) => x.on),
  documents: p.documents.filter((x) => x.on),
  // A unit without a volume is not written (nothing to print).
  volumeUnit: p.volume || p.volumeUnit === 'TBD' ? p.volumeUnit : '',
});

const sample = (): Proposal => ({
  ...emptyProposal(),
  startDate: '2027-01-04',
  startNote: 'Tentative',
  cargo: 'Canned food',
  volume: '1200',
  volumeUnit: 'Pallets',
  condition: 'Ambient 22–24 °C',
  durationMonths: '6',
  storageType: 'Dry – racked',
  location: 'Main warehouse',
  handling: 'Warehouse',
  palletSpec: '100 × 120 cm',
  inclusions: [
    { text: 'Stock report', on: true },
    { text: 'Not ticked', on: false },
  ],
  exclusions: [{ text: 'Customs clearance and duties', on: true }],
  minBilling: '1500',
  minBillingPer: 'month',
  invoiceCycle: 'Month end',
  releaseCondition: true,
  documents: [{ text: 'Packing list of the cargo', on: true }],
  clauses: [
    { kind: 'validity', text: '' },
    { kind: 'notice', text: '30' },
    { kind: 'hours', text: 'Monday to Friday 9 AM to 6 PM' },
    { kind: 'text', text: 'All space is subject to availability.' },
  ],
  notes: 'Line one\n- a dash line\n\nAfter a blank line',
});

describe('proposal-format', () => {
  it('writes readable remarks with fixed headings and numbered terms', () => {
    const t = toText(sample(), { currency: 'AED', validUntil: '2026-12-30' });
    expect(t.remarks).toContain('REQUIREMENTS\n- Start date: 4 Jan 2027 (tentative)');
    expect(t.remarks).toContain('- Volume: 1,200 Pallets');
    expect(t.remarks).toContain('- Expected duration: 6 months');
    expect(t.remarks).toContain('SCOPE — INCLUDED\n- Stock report');
    expect(t.remarks).not.toContain('Not ticked');
    expect(t.remarks).toContain('- Minimum billing: AED 1,500 per month');
    expect(t.remarks).toContain(`- Goods release: ${RELEASE_SENTENCE}`);
    expect(t.remarks.endsWith('NOTES\nLine one\n- a dash line\n\nAfter a blank line')).toBe(true);
    expect(t.commercialTerms.split('\n')).toEqual([
      '1. Validity: This quotation is valid until 30 Dec 2026.',
      "2. Either party can terminate this contract by giving 30 days' written notice.",
      '3. Operating hours: Monday to Friday 9 AM to 6 PM',
      '4. All space is subject to availability.',
    ]);
  });

  it('round-trips', () => {
    const p = sample();
    const t = toText(p, { currency: 'AED', validUntil: '2026-12-30' });
    expect(fromText(t.remarks, t.commercialTerms)).toEqual(saved(p));
  });

  it('round-trips immediate start and TBD volume', () => {
    const p = { ...emptyProposal(), startNote: 'Immediate' as const, volumeUnit: 'TBD' };
    expect(fromText(toRemarks(p, 'AED'), '')).toEqual(p);
  });

  it('opens an old quotation with plain remarks entirely in Notes', () => {
    const p = fromText('Customer wants weekly reports.\nCall before delivery.', null);
    expect(p.notes).toBe('Customer wants weekly reports.\nCall before delivery.');
    expect(p.clauses).toEqual([]);
    expect(toRemarks(p, 'AED')).toBe('Customer wants weekly reports.\nCall before delivery.');
  });

  it('keeps plain old terms as a clause and never loses unknown text', () => {
    expect(parseTerms('Rates are valid for the period shown.\nVAT as applicable.')).toEqual([
      { kind: 'text', text: 'Rates are valid for the period shown. VAT as applicable.' },
    ]);
    const p = fromText('REQUIREMENTS\n- Colour: blue\nstray line\nFACILITY\n- Location: Yard 2', '');
    expect(p.location).toBe('Yard 2');
    expect(p.notes).toBe('Colour: blue\nstray line');
  });

  it('merges standard checklist items, keeping custom ones', () => {
    const merged = withStandard(
      [
        { text: 'Packing list of the cargo', on: true },
        { text: 'Own', on: true },
      ],
      STANDARD_DOCUMENTS,
    );
    expect(merged).toHaveLength(STANDARD_DOCUMENTS.length + 1);
    expect(merged.find((x) => x.text === 'Packing list of the cargo')?.on).toBe(true);
    expect(merged.find((x) => x.text === 'Finance department details')?.on).toBe(false);
    expect(merged.at(-1)).toEqual({ text: 'Own', on: true });
  });

});
