import { describe, expect, it } from 'vitest';
import { hardCloseProblem } from './period-rules';

describe('hardCloseProblem (BE-011)', () => {
  it('blocks a hard close with an open control and names it', () => {
    expect(hardCloseProblem({ status: 'HardClosed', arControlStatus: 'Open' })).toMatch(
      /receivables control/,
    );
  });
  it('allows a hard close with empty or closed controls', () => {
    expect(hardCloseProblem({ status: 'HardClosed', apControlStatus: 'Closed' })).toBeUndefined();
  });
  it('ignores other statuses', () => {
    expect(hardCloseProblem({ status: 'SoftClosed', glControlStatus: 'Open' })).toBeUndefined();
  });
});
