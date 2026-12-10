import { asNumber, csvCell, exportFileName, guardFormula, sheetRows, toCsv } from './export-data';
import { scrapePage } from './scrape';

describe('CSV', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"');
    expect(csvCell(' padded ')).toBe('" padded "');
    expect(csvCell(null)).toBe('');
    expect(csvCell(12.5)).toBe('12.5');
  });

  it('guards against formula injection', () => {
    for (const v of ['=SUM(A1)', '+1', '-2+3', '@cmd', '\tx'])
      expect(csvCell(v).replace(/^"/, '')).toMatch(/^'/);
    expect(guardFormula('=1+1')).toBe("'=1+1");
    expect(guardFormula('QT-1')).toBe('QT-1');
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
  });

  it('starts with a UTF-8 byte-order mark and uses CRLF', () => {
    const csv = toCsv([
      ['Customer', 'شركة'],
      ['Total', 'AED 1,000.00'],
    ]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1)).toBe('Customer,شركة\r\nTotal,"AED 1,000.00"\r\n');
  });
});

describe('asNumber', () => {
  it('turns plain amounts into numbers and leaves codes as text', () => {
    expect(asNumber('1,234.50')).toBe(1234.5);
    expect(asNumber('-12')).toBe(-12);
    expect(asNumber('00123')).toBeUndefined();
    expect(asNumber('AED 1,200.00')).toBeUndefined();
    expect(asNumber('QT-1')).toBeUndefined();
  });
});

describe('exportFileName', () => {
  const day = new Date(2026, 11, 10);
  it('is <name>-<yyyymmdd>.<ext>', () => {
    expect(exportFileName('QT-261209-143005', 'xlsx', day)).toBe('QT-261209-143005-20261210.xlsx');
    expect(exportFileName('Sales orders', '.csv', day)).toBe('Sales-orders-20261210.csv');
  });

  it('removes path separators, control and reserved characters', () => {
    expect(exportFileName('../../etc/passwd', 'csv', day)).toBe('etc-passwd-20261210.csv');
    expect(exportFileName('a<b>:"c|d?*', 'csv', day)).toBe('a-b-c-d-20261210.csv');
    expect(exportFileName('CON', 'csv', day)).toBe('export-20261210.csv');
    expect(exportFileName('', 'pdf', day)).toBe('export-20261210.pdf');
    expect(exportFileName(null, 'pdf', day)).toBe('export-20261210.pdf');
  });
});

describe('scrapePage', () => {
  it('reads the title, label/value pairs and tables, skipping buttons and hidden columns', () => {
    document.body.innerHTML = `
      <main>
        <h1>Quotation QT-1</h1>
        <dl><div><dt>Customer</dt><dd>Acme <button>Edit</button></dd></div><div><dt>Total</dt><dd>AED 100.00</dd></div></dl>
        <table><caption>Lines</caption>
          <thead><tr><th>Service</th><th>Qty</th><th><span data-export-ignore>Print</span></th></tr></thead>
          <tbody><tr><td>Storage</td><td>2</td><td><button aria-label="Print">P</button></td></tr></tbody>
        </table>
        <div hidden><dl><dt>Secret</dt><dd>x</dd></dl></div>
      </main>`;
    const sheet = scrapePage(document.querySelector('main')!);
    expect(sheet.title).toBe('Quotation QT-1');
    expect(sheet.fields).toEqual([
      ['Customer', 'Acme'],
      ['Total', 'AED 100.00'],
    ]);
    expect(sheet.tables).toEqual([{ title: 'Lines', header: ['Service', 'Qty'], rows: [['Storage', '2']] }]);
    expect(sheetRows(sheet)).toEqual([
      ['Quotation QT-1'],
      [],
      ['Customer', 'Acme'],
      ['Total', 'AED 100.00'],
      [],
      ['Lines'],
      ['Service', 'Qty'],
      ['Storage', '2'],
    ]);
  });
});
