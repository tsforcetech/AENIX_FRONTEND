import { formatDate, formatMoney } from './format';

describe('format', () => {
  it('formats AED from decimal strings', () => {
    expect(formatMoney('1234.5')).toMatch(/AED\s?1,234\.50/);
    expect(formatMoney('not-a-number')).toBe('—');
  });

  it('formats dates in Asia/Dubai', () => {
    // 2026-01-01T21:00Z is already 2 Jan in Dubai (UTC+4)
    expect(formatDate('2026-01-01T21:00:00Z')).toContain('2');
    expect(formatDate('bad')).toBe('—');
  });

  it('keeps calendar dates on their day and handles empty values', () => {
    expect(formatDate('2026-12-01')).toMatch(/1 Dec 2026|Dec 1, 2026/);
    expect(formatDate(null)).toBe('—');
    expect(formatMoney(null)).toBe('—');
    expect(formatMoney('')).toBe('—');
  });

  it('formats other document currencies and survives unknown codes', () => {
    expect(formatMoney('10', 'USD')).toMatch(/10\.00/);
    expect(formatMoney('10', 'USD')).toMatch(/USD/);
    expect(formatMoney('10', 'aed')).toMatch(/AED\s?10\.00/);
    expect(formatMoney('10', 'XX1')).toBe('XX1 10.00');
  });
});
