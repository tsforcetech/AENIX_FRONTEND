import { describe, expect, it } from 'vitest';
import { percentToAmount } from './LineGrid';

describe('percentToAmount', () => {
  it('turns a percentage into an amount of the base', () => {
    expect(percentToAmount('10%', 250)).toBe('25.00');
    expect(percentToAmount(' 12.5 % ', 80)).toBe('10.00');
    expect(percentToAmount('7%', 33.33)).toBe('2.33');
  });
  it('leaves amounts and other text unchanged', () => {
    expect(percentToAmount('15', 100)).toBe('15');
    expect(percentToAmount('', 100)).toBe('');
    expect(percentToAmount('abc%', 100)).toBe('abc%');
  });
});
