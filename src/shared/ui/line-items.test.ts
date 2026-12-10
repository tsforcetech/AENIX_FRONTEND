import { describe, expect, it } from 'vitest';
import {
  ENABLED,
  HIDDEN,
  disabledGate,
  editLineLabel,
  errorsForLine,
  lineGate,
  priceState,
  removeAt,
  removeLineLabel,
  removeQuestion,
  replaceAt,
  withMinimum,
} from './line-items';

describe('lineGate', () => {
  it('hides the action without permission or when the status no longer allows changes', () => {
    expect(lineGate({ permitted: false, statusAllows: true })).toEqual(HIDDEN);
    expect(lineGate({ permitted: true, statusAllows: false })).toEqual(HIDDEN);
    // Even an unsupported action stays hidden for someone who could not use it anyway.
    expect(lineGate({ permitted: false, statusAllows: true, supported: false })).toEqual(HIDDEN);
  });

  it('shows an unsupported action disabled with its explanation', () => {
    expect(
      lineGate({ permitted: true, statusAllows: true, supported: false, unsupportedReason: 'Not yet.' }),
    ).toEqual(disabledGate('Not yet.'));
    expect(lineGate({ permitted: true, statusAllows: true, supported: false })).toEqual(
      disabledGate('This change is not available yet.'),
    );
  });

  it('disables a locked line and enables the rest', () => {
    expect(lineGate({ permitted: true, statusAllows: true, lockedReason: 'Completed.' })).toEqual(
      disabledGate('Completed.'),
    );
    expect(lineGate({ permitted: true, statusAllows: true })).toEqual(ENABLED);
  });

  it('blocks removing below the minimum number of lines', () => {
    expect(withMinimum(ENABLED, 2, 2, 'Needs two lines.')).toEqual(disabledGate('Needs two lines.'));
    expect(withMinimum(ENABLED, 3, 2, 'Needs two lines.')).toEqual(ENABLED);
    expect(withMinimum(HIDDEN, 1, 1, 'x')).toEqual(HIDDEN);
    expect(withMinimum(disabledGate('Locked.'), 1, 1, 'x')).toEqual(disabledGate('Locked.'));
  });
});

describe('labels', () => {
  it('names each action by line number and what the line is', () => {
    expect(editLineLabel(2, 'Pallet  storage ')).toBe('Edit line 2 – Pallet storage');
    expect(removeLineLabel(1, '')).toBe('Remove line 1 – line');
    expect(removeQuestion('Customs clearance', 'quotation')).toBe(
      'Remove Customs clearance from this quotation?',
    );
  });
});

describe('full line sets', () => {
  const lines = ['a', 'b', 'c'];
  it('replaces and removes by index without touching the others', () => {
    expect(replaceAt(lines, 1, 'B')).toEqual(['a', 'B', 'c']);
    expect(removeAt(lines, 0)).toEqual(['b', 'c']);
    expect(lines).toEqual(['a', 'b', 'c']);
  });
  it('refuses an index that is not a line', () => {
    expect(() => replaceAt(lines, 3, 'x')).toThrow(RangeError);
    expect(() => removeAt(lines, -1)).toThrow(RangeError);
  });
  it('maps the edited line error to the single-line editor', () => {
    expect(errorsForLine({ 2: 'Qty is required.', 0: 'x' }, 2)).toEqual({ 0: 'Qty is required.' });
    expect(errorsForLine({ 0: 'x' }, 1)).toEqual({});
  });
});

describe('priceState', () => {
  const priced = { isUnpriced: false, rateSourceType: 'SellingNegotiated' };
  const later = { isUnpriced: true, rateSourceType: 'UnpricedDraft' };
  it('only calls it priced when every line has a price', () => {
    expect(priceState([priced, priced])).toEqual({ kind: 'priced' });
    expect(priceState([priced, later])).toEqual({ kind: 'partly', priced: 1, count: 2 });
    expect(priceState([later, { rateSourceType: 'UnpricedDraft' }])).toEqual({ kind: 'none', count: 2 });
    expect(priceState([])).toEqual({ kind: 'empty' });
  });
  it('cannot tell when the response has no lines', () => {
    expect(priceState(undefined)).toEqual({ kind: 'unknown' });
    expect(priceState(null)).toEqual({ kind: 'unknown' });
  });
});
