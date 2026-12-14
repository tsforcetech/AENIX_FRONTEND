import {
  isMultiCell,
  matchOption,
  parseClipboardGrid,
  parseNumber,
  pasteIntoRows,
  pastedTitle,
} from './grid-paste';

describe('parseClipboardGrid', () => {
  it('splits Excel text into rows and cells, dropping the trailing newline', () => {
    expect(parseClipboardGrid('a\tb\tc\r\nd\te\tf\r\n')).toEqual([
      ['a', 'b', 'c'],
      ['d', 'e', 'f'],
    ]);
  });
  it('keeps tabs, newlines and doubled quotes inside quoted cells', () => {
    expect(parseClipboardGrid('"x\ty"\t"line 1\nline 2"\t"say ""hi"""\n')).toEqual([
      ['x\ty', 'line 1\nline 2', 'say "hi"'],
    ]);
  });
  it('drops blank rows and trims cells, keeping empty cells in place', () => {
    expect(parseClipboardGrid('  a \t\t c\n\n\t\n')).toEqual([['a', '', 'c']]);
  });
  it('tells a multi-cell paste from a single value', () => {
    expect(isMultiCell('hello\r\n')).toBe(false);
    expect(isMultiCell('a\tb')).toBe(true);
    expect(isMultiCell('a\nb')).toBe(true);
  });
});

describe('parseNumber', () => {
  it.each([
    ['1,234.50', '1234.50'],
    ['AED 1 200', '1200'],
    ['(12.5)', '-12.5'],
    ['-3', '-3'],
    ['12%', '12'],
    ['7.', '7'],
    ['', ''],
  ])('%s → %s', (raw, out) => expect(parseNumber(raw)).toBe(out));
  it('keeps text that is not a number so the form check can point at it', () => {
    expect(parseNumber('about ten')).toBe('about ten');
  });
});

describe('matchOption', () => {
  const opts = [
    { value: 'svc-1', label: 'STOR · Storage' },
    { value: 'svc-2', label: 'HAND · Handling' },
  ];
  it('matches by value, label, code or name, ignoring case', () => {
    expect(matchOption('svc-2', opts)).toBe('svc-2');
    expect(matchOption('stor · storage', opts)).toBe('svc-1');
    expect(matchOption('hand', opts)).toBe('svc-2');
    expect(matchOption('Storage', opts)).toBe('svc-1');
    expect(matchOption('nothing', opts)).toBeUndefined();
  });
});

describe('pasteIntoRows', () => {
  type R = { svc: string; qty: string; note: string };
  const blank = (): R => ({ svc: '', qty: '1', note: '' });
  const fields = [
    {
      key: 'svc',
      kind: 'pick' as const,
      options: [{ value: 's1', label: 'STOR · Storage' }],
      set: (r: R, v: string) => ({ ...r, svc: v }),
    },
    { key: 'qty', kind: 'number' as const, set: (r: R, v: string) => ({ ...r, qty: v }) },
    { key: 'note', kind: 'text' as const, set: (r: R, v: string) => ({ ...r, note: v }) },
  ];
  it('fills across and down from the start cell, adding rows as needed', () => {
    const r = pasteIntoRows(
      [blank()],
      0,
      'svc',
      [
        ['STOR', '1,000', 'a'],
        ['nope', '2', 'b', 'ignored'],
      ],
      fields,
      blank,
    );
    expect(r.count).toBe(2);
    expect(r.rows).toEqual([
      { svc: 's1', qty: '1000', note: 'a' },
      { svc: '', qty: '2', note: 'b' },
    ]);
  });
  it('starts at a later column and only writes editable columns', () => {
    const r = pasteIntoRows([blank(), blank()], 1, 'qty', [['5', 'x', 'y']], fields, blank);
    expect(r.rows[1]).toEqual({ svc: '', qty: '5', note: 'x' });
    expect(r.rows[0]).toEqual(blank());
  });
  it('words the toast', () => {
    expect(pastedTitle(1)).toBe('Pasted 1 row');
    expect(pastedTitle(5)).toBe('Pasted 5 rows');
  });
});
