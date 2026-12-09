import { describe, expect, it } from 'vitest';
import { ProblemDetailsError } from '@/shared/api/problem-details';
import { autoNumber, isDuplicateNumber } from './docNumber';

describe('autoNumber', () => {
  const now = new Date(2026, 11, 9, 14, 30, 5);
  it('formats PREFIX-YYMMDD-HHMMSS', () => {
    expect(autoNumber('SO', 0, now)).toBe('SO-261209-143005');
  });
  it('adds a suffix on retries', () => {
    expect(autoNumber('QT', 1, now)).toBe('QT-261209-143005-2');
  });
});

describe('isDuplicateNumber', () => {
  it('detects "already exists" validation errors', () => {
    const e = new ProblemDetailsError({
      status: 400,
      detail: "Quotation with number 'QT-1' already exists.",
    });
    expect(isDuplicateNumber(e)).toBe(true);
  });
  it('ignores concurrency conflicts and other errors', () => {
    expect(isDuplicateNumber(new ProblemDetailsError({ status: 409, detail: 'Concurrency conflict.' }))).toBe(
      false,
    );
    expect(isDuplicateNumber(new ProblemDetailsError({ status: 400, detail: 'Customer is inactive.' }))).toBe(
      false,
    );
    expect(isDuplicateNumber(new Error('x'))).toBe(false);
  });
});
