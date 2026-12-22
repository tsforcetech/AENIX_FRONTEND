import aenixLogo from '@/assets/aenix-logo-print.png?inline';
import type { Quotation } from './commercial-api';
import type { SalesOrder } from './so-api';
import {
  RELEASE_SENTENCE,
  hasSections,
  minBillingText,
  startText,
  volumeText,
  type Proposal,
} from './proposal-format';
import { chargeKindLabel, type RemittanceBankDto } from './proposal-api';
import { clauseLine, fromQuotation, isStructured } from './proposal-structured';

/**
 * Quotation and sales-order printouts in the company's own proposal design (owner's "Storage Proposal"
 * PDFs): logo and company block on every page, red numbered section headings, inclusions / exclusions in
 * two columns, the commercial table, terms and a customer-acceptance block. Built as one HTML document
 * that the browser prints or saves as PDF. The server renderer (EnterprisePdfRenderer) has one fixed
 * layout; matching it there is a backend item (BE-200).
 *
 * Everything here is data already on the quotation / order: nothing is invented, no amounts are worked
 * out except the line amounts and the total the API already returns.
 */
export interface CompanyBlock {
  name: string;
  lines: string[];
  logoUrl?: string | null;
}
export interface PartyBlock {
  name: string;
  attention?: string | null;
  email?: string | null;
  phone?: string | null;
}
interface Line {
  description: string;
  uom: string;
  qty?: number;
  rate: number | null;
  amount?: number | null;
  notes: string;
}
interface Section {
  title: string;
  html: string;
}
export interface PrintDoc {
  title: string;
  fileTitle: string;
  issueDate: string;
  company: CompanyBlock;
  party: PartyBlock;
  reference: [string, string][];
  sections: Section[];
}

const esc = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "14-Dec-2026", as on the company's proposals. */
export function docDate(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}-${MON[Number(m[2]) - 1]}-${m[1]}` : '';
}
const num = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 3 });
const money = (n: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Only web or same-site images go in the printout (no javascript: or other schemes). */
const safeImage = (u: string | null | undefined) =>
  u && /^(https:\/\/|\/(?!\/)|data:image\/(png|jpeg|gif|webp);)/i.test(u.trim()) ? u.trim() : '';

const bullets = (items: string[]) =>
  items.length ? `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
const facts = (rows: [string, string][]) => {
  const shown = rows.filter(([, v]) => v.trim());
  return shown.length
    ? `<ul class="facts">${shown
        .map(([k, v]) => `<li><span class="k">${esc(k)}:</span><span>${esc(v)}</span></li>`)
        .join('')}</ul>`
    : '';
};

function linesTable(lines: Line[], currency: string, o: { qty: boolean; total?: number | null }) {
  const head = o.qty
    ? ['Description', 'UOM', 'Qty', `Rate (${currency})`, `Amount (${currency})`, 'Notes']
    : ['Description', 'UOM', `Rate (${currency})`, 'Notes'];
  const rows = lines
    .map((l) => {
      // Proposal rates print as typed (1.9); priced tables with amounts use two decimals (1,757.50).
      const rate = l.rate == null ? 'TBA' : o.qty ? money(l.rate) : num(l.rate);
      const cells = o.qty
        ? [
            esc(l.description),
            esc(l.uom),
            esc(l.qty == null ? '' : num(l.qty)),
            esc(rate),
            esc(l.amount == null ? '' : money(l.amount)),
            esc(l.notes),
          ]
        : [esc(l.description), esc(l.uom), esc(rate), esc(l.notes)];
      return `<tr>${cells.map((c, i) => `<td class="c${i}">${c}</td>`).join('')}</tr>`;
    })
    .join('');
  const total =
    o.qty && o.total != null
      ? `<tr class="total"><td colspan="4">Total (${esc(currency)}, excluding 5% VAT)</td><td class="c4">${esc(
          money(o.total),
        )}</td><td></td></tr>`
      : '';
  return `<table class="grid${o.qty ? ' qty' : ''}"><thead><tr>${head
    .map((h, i) => `<th class="c${i}">${esc(h)}</th>`)
    .join('')}</tr></thead><tbody>${rows}${total}</tbody></table>`;
}

const vatNote = (currency: string) =>
  `<p class="muted">All rates are quoted in ${esc(currency)} and are exclusive of 5% VAT unless explicitly stated otherwise.</p>`;

export interface Signatory {
  name?: string | null;
  position?: string | null;
  date?: string | null;
}

function acceptance(customer: string, company: string, what: string, signed?: Signatory) {
  const sig = (who: string, rows: [string, string][]) =>
    `<div class="sig"><p>For and on behalf of <b>${esc(who)}</b></p>${rows
      .map(([k, v]) => `<p>${k}:${v ? ` ${esc(v)}` : ''}</p>`)
      .join('')}<p>Stamp &amp; Signature: ____________________</p></div>`;
  return `<p>We hereby confirm that we have reviewed and understood the above terms and conditions. We accept the ${what} and agree to settle all associated costs as outlined in this document, in accordance with the agreed payment terms upon delivery of the services.</p><div class="sigs">${sig(
    customer,
    [
      ['Name', signed?.name ?? ''],
      ['Position', signed?.position ?? ''],
      ['Date', signed?.date ? docDate(signed.date) : ''],
    ],
  )}${sig(company, [
    ['Name', ''],
    ['Position', ''],
    ['Mobile', ''],
  ])}</div>`;
}

/** The remittance account as printed: masked number only (BE-138). */
function bankSection(b: RemittanceBankDto | null | undefined): Section | undefined {
  if (!b) return undefined;
  return {
    title: 'Payment & Banking',
    html: facts([
      ['Account name', b.accountName],
      ['Bank', b.bankName ?? ''],
      ['Account number', b.maskedAccountNumber ?? ''],
      ['SWIFT / BIC', b.swiftBic ?? ''],
      ['Currency', b.currencyCode],
    ]),
  };
}

/** Requirements, facility and scope sections of a proposal (shared by the quotation and the order). */
function proposalSections(p: Proposal, structured: boolean): Section[] {
  const out: Section[] = [];
  const req = facts([
    ['Storage Start Date', startText(p)],
    ['Type of Cargo', p.cargo],
    ['Total Volume', volumeText(p)],
    ['Storage condition', p.condition],
    ['Expected duration', p.durationMonths.trim() ? `${p.durationMonths.trim()} months` : ''],
  ]);
  if (req)
    out.push({
      title: 'Understanding of Requirements',
      html: `<p>Based on our discussion, we understand the requirements as follows:</p>${req}`,
    });
  const fac = facts([
    ['Storage Location', p.warehouseName],
    ['Storage Type', p.storageType],
    ['Handling Responsibility', p.handling],
    [structured ? 'Facility notes' : 'Storage Location', p.location],
    ['Pallet specification', p.palletSpec],
  ]);
  if (fac) out.push({ title: 'Offered facility details', html: fac });
  const inc = p.inclusions.filter((x) => x.on).map((x) => x.text);
  const exc = p.exclusions.filter((x) => x.on).map((x) => x.text);
  if (inc.length || exc.length)
    out.push({
      title: 'Scope of Services',
      html: `<table class="scope"><thead><tr><th>Inclusions</th><th>Exclusions</th></tr></thead><tbody><tr><td>${bullets(
        inc,
      )}</td><td>${bullets(exc)}</td></tr></tbody></table>`,
    });
  return out;
}

const conditionsHtml = (p: Proposal, cur: string, paymentDays: number | null | undefined) => {
  const rows = [
    ['Minimum billing', minBillingText(p, cur)],
    ['Invoice Date', p.invoiceCycle === 'Month end' ? 'End of each month' : p.invoiceCycle],
    ['Payment Terms', paymentText(paymentDays)],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `<p><b>${esc(k)}:</b> ${esc(v)}</p>`)
    .join('');
  return `${rows}${p.releaseCondition ? `<p>${esc(p.releaseText || RELEASE_SENTENCE)}</p>` : ''}`;
};

const docsOf = (p: Proposal) => [
  ...p.docs.map((d) => d.name).filter(Boolean),
  ...p.documents.filter((x) => x.on).map((x) => x.text),
];

/** A line's notes with its charge kind and rate text (BE-136). */
const lineNotes = (l: { remarks?: unknown; chargeKind?: string | null; rateDisplayText?: string | null }) =>
  [typeof l.remarks === 'string' ? l.remarks : '', chargeKindLabel(l.chargeKind), l.rateDisplayText ?? '']
    .filter((x) => x && x.trim())
    .join(' · ');

const paymentText = (days: number | null | undefined) =>
  days == null
    ? ''
    : days === 0
      ? 'On receipt of the invoice.'
      : `Within ${days} days from the invoice date.`;

/** A quotation: the storage-proposal layout when it carries proposal sections, else a priced quotation. */
export function quotationDoc(q: Quotation, company: CompanyBlock): PrintDoc {
  const structured = isStructured(q);
  const p = fromQuotation(q);
  const proposal = structured || hasSections(p);
  const cur = q.currency || 'AED';
  const lines: Line[] = (q.lines ?? []).map((l) => ({
    description: l.description || l.serviceName || '',
    uom: l.unitOfMeasure,
    qty: l.quantity,
    rate: l.isUnpriced ? null : l.unitSellingPrice,
    amount: l.isUnpriced ? null : l.lineAmount,
    notes: lineNotes(l),
  }));
  const sections: Section[] = proposal ? proposalSections(p, structured) : [];
  const party = q.customerName ?? q.customerCode ?? 'Customer';
  sections.push({
    title: proposal ? 'Commercial Proposal' : 'Services and rates',
    html: `${vatNote(cur)}${linesTable(lines, cur, {
      qty: !proposal,
      total: proposal ? null : q.subtotalAmount,
    })}<div class="after">${conditionsHtml(p, cur, q.paymentTermsDays)}</div>`,
  });
  const bank = bankSection(q.remittanceBankAccount);
  if (bank) sections.push(bank);
  const docs = docsOf(p);
  if (docs.length) sections.push({ title: 'Required Documents from the client', html: bullets(docs) });
  const terms = proposal
    ? p.clauses.map((c) => clauseLine(c, q.validUntil)).filter(Boolean)
    : (q.commercialTerms ?? '')
        .split(/\r?\n/)
        .map((t) => t.replace(/^\d+[.)]\s+/, '').trim())
        .filter(Boolean);
  if (!terms.some((t) => /^Validity:/i.test(t)) && q.validUntil)
    terms.unshift(`Validity: This quotation is valid until ${docDate(q.validUntil)}.`);
  sections.push({ title: 'General Terms & Conditions', html: bullets(terms) });
  const notes = proposal ? p.notes.trim() : (q.remarks ?? '').trim();
  if (notes) sections.push({ title: 'Notes', html: `<p class="pre">${esc(notes)}</p>` });
  sections.push({
    title: 'Customer Acceptance',
    html: acceptance(party, company.name, 'quoted rates', {
      name: q.acceptedByName,
      position: q.acceptedByDesignation,
      date: q.acceptedDate,
    }),
  });
  return {
    title: proposal ? 'STORAGE PROPOSAL' : 'QUOTATION',
    fileTitle: `${proposal ? 'Storage Proposal' : 'Quotation'} ${q.quotationNumber} - ${party}`,
    issueDate: docDate(q.quotationDate),
    company,
    party: { name: party, attention: q.contactPerson, email: q.contactEmail, phone: q.contactPhone },
    reference: [
      ['Quotation No', q.quotationNumber],
      ['Revision', String(q.currentRevisionNumber ?? '')],
      ['Valid until', docDate(q.validUntil)],
      ...(q.enquiryNumber ? ([['Enquiry', q.enquiryNumber]] as [string, string][]) : []),
    ],
    sections,
  };
}

/**
 * A sales order in the same design: order details, the services ordered, notes and acceptance. When the
 * order came from a quotation that carries a proposal (and that quotation could be read), its scope,
 * conditions, bank, required documents and terms are printed too, from the quotation as saved.
 */
export function salesOrderDoc(so: SalesOrder, company: CompanyBlock, quote?: Quotation): PrintDoc {
  const cur = so.currency || 'AED';
  const party = so.customerName ?? so.customerCode ?? 'Customer';
  const lines: Line[] = (so.lines ?? []).map((l) => ({
    description: l.description || l.serviceName || '',
    uom: l.unitOfMeasure,
    qty: l.orderedQuantity,
    rate: l.isUnpriced ? null : l.unitSellingPrice,
    amount: l.isUnpriced ? null : l.commercialAmount,
    notes: lineNotes(l as { remarks?: unknown; chargeKind?: string | null; rateDisplayText?: string | null }),
  }));
  const route = [so.originLocation, so.destinationLocation].filter(Boolean).join(' → ');
  const sections: Section[] = [];
  const det = facts([
    ['Expected service date', docDate(so.expectedServiceDate)],
    ['Transport mode', so.transportMode ?? ''],
    ['Route', route],
    ['Project', so.projectCode ?? ''],
    ['Contract', so.contractNumber ?? ''],
  ]);
  if (det) sections.push({ title: 'Order details', html: det });
  sections.push({
    title: 'Services ordered',
    html: `${vatNote(cur)}${linesTable(lines, cur, { qty: true, total: so.subtotalAmount })}`,
  });
  const fromQuote = quote && quote.id === so.quotationId ? quote : undefined;
  if (fromQuote && (isStructured(fromQuote) || hasSections(fromQuotation(fromQuote)))) {
    const p = fromQuotation(fromQuote);
    const structured = isStructured(fromQuote);
    sections.splice(det ? 1 : 0, 0, ...proposalSections(p, structured));
    const cond = conditionsHtml(p, cur, fromQuote.paymentTermsDays);
    if (cond) sections.push({ title: 'Commercial conditions', html: cond });
    const bank = bankSection(fromQuote.remittanceBankAccount);
    if (bank) sections.push(bank);
    const docs = docsOf(p);
    if (docs.length) sections.push({ title: 'Required Documents from the client', html: bullets(docs) });
    const terms = p.clauses
      .filter((c) => c.kind !== 'validity')
      .map((c) => clauseLine(c, fromQuote.validUntil))
      .filter(Boolean);
    if (terms.length) sections.push({ title: 'General Terms & Conditions', html: bullets(terms) });
  }
  if (so.notes?.trim()) sections.push({ title: 'Notes', html: `<p class="pre">${esc(so.notes.trim())}</p>` });
  sections.push({ title: 'Customer Acceptance', html: acceptance(party, company.name, 'order') });
  return {
    title: 'SALES ORDER',
    fileTitle: `Sales Order ${so.orderNumber} - ${party}`,
    issueDate: docDate(so.orderDate),
    company,
    party: { name: party },
    reference: [
      ['Order No', so.orderNumber],
      ['Version', String(so.currentVersionNumber ?? '')],
      ...([
        ['Customer PO', so.customerPoRef ?? ''],
        ['Quotation', so.quotationNumber ?? ''],
      ].filter(([, v]) => v) as [string, string][]),
    ],
    sections,
  };
}

const RED = '#a3211c';
const CSS = `
@page {
  size: A4; margin: 14mm 14mm 16mm;
  @bottom-right { content: "Page " counter(page) " of " counter(pages); font-family: Arial, Helvetica, sans-serif; font-size: 7.5pt; font-style: italic; color: #777; vertical-align: top; padding-top: 3mm; }
}
* { box-sizing: border-box; }
body { margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; font-family: Arial, Helvetica, sans-serif; font-size: 10pt; color: #222; }
.page { width: 100%; border-collapse: collapse; }
.page > thead td, .page > tfoot td { padding: 0; }
.hdr { display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 8mm; }
.hdr img { max-height: 22mm; max-width: 70mm; }
.hdr .brand { font-size: 20pt; font-weight: bold; color: ${RED}; }
.co { text-align: left; font-size: 8pt; line-height: 1.35; color: #444; min-width: 52mm; }
.co b { color: ${RED}; display: block; }
.ftr { border-top: 1px solid #bbb; margin-top: 6mm; padding-top: 2mm; font-size: 7.5pt; font-style: italic; color: #777; }
.issue { margin: 2mm 0 6mm; }
h1 { text-align: center; color: ${RED}; font-size: 11pt; text-decoration: underline; margin: 0 0 6mm; }
.for { color: ${RED}; font-weight: bold; margin: 0 0 2mm; }
.party { width: 100%; border-collapse: collapse; margin-bottom: 7mm; }
.party td { border: 1px solid #bbb; width: 50%; vertical-align: top; padding: 4mm 3mm; min-height: 20mm; }
.party .n { font-weight: bold; font-size: 11pt; }
.party a { color: #1a4fb5; }
.ref td { border: 0; padding: 0.4mm 0; width: auto; }
.ref .k { color: #666; padding-right: 3mm; }
h2 { color: ${RED}; font-size: 10pt; margin: 7mm 0 3mm; padding-bottom: 1.5mm; border-bottom: 1px solid #555; break-after: avoid; }
section { break-inside: auto; }
ul { margin: 2mm 0; padding-left: 6mm; }
li { margin: 0.8mm 0; }
.facts li span.k { display: inline-block; min-width: 45mm; }
p { margin: 1.2mm 0; }
.muted { color: #666; margin-bottom: 3mm; }
.pre { white-space: pre-line; }
table.grid, table.scope { width: 100%; border-collapse: collapse; }
table.grid th, table.scope th { background: ${RED}; color: #fff; font-weight: bold; padding: 2mm; border: 1px solid ${RED}; text-align: center; }
table.grid td, table.scope td { border: 1px solid #bbb; padding: 2mm; vertical-align: top; }
table.grid td.c1, table.grid td.c2 { text-align: center; }
table.grid:not(.qty) td.c2 { text-align: center; }
table.grid.qty td.c2, table.grid.qty td.c3, table.grid.qty td.c4 { text-align: right; }
table.grid tr { break-inside: avoid; }
table.grid tr.total td { font-weight: bold; text-align: right; }
table.scope td { width: 50%; }
.after { margin-top: 3mm; }
.sigs { display: flex; gap: 10mm; margin-top: 8mm; break-inside: avoid; }
.sig { flex: 1; }
.sig p { margin: 1.5mm 0; }
.bar { position: sticky; top: 0; display: flex; gap: 8px; justify-content: flex-end; padding: 8px; background: #f4f4f4; border-bottom: 1px solid #ddd; font-family: Arial, sans-serif; }
.bar button { font: inherit; padding: 6px 14px; border-radius: 6px; border: 1px solid #999; background: #fff; cursor: pointer; }
.bar button.go { background: ${RED}; color: #fff; border-color: ${RED}; }
.sheet { max-width: 210mm; margin: 0 auto; padding: 10mm 12mm; background: #fff; }
@media screen { html { background: #e9e9e9; } .sheet { margin: 12px auto; box-shadow: 0 1px 6px rgba(0,0,0,.2); } }
@media print { .bar { display: none; } .sheet { padding: 0; max-width: none; } }
`;

/** The whole printable HTML document (header and footer repeat on every printed page). */
export function renderDoc(d: PrintDoc): string {
  // The company record's logo when it has one, else the Aenix logo shipped with the app (inline, so the
  // print tab needs no network).
  const logo = safeImage(d.company.logoUrl) || safeImage(aenixLogo);
  const head = `<div class="hdr">${
    logo
      ? `<img src="${esc(logo)}" alt="${esc(d.company.name)}">`
      : `<div class="brand">${esc(d.company.name)}</div>`
  }<div class="co"><b>${esc(d.company.name)}</b>${d.company.lines.map(esc).join('<br>')}</div></div>`;
  const p = d.party;
  const ref = d.reference
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><td class="k">${esc(k)}</td><td>${esc(v)}</td></tr>`)
    .join('');
  const partyBox = `<p class="for">Prepared For</p><table class="party"><tr><td><div class="n">${esc(p.name)}</div>${
    p.attention ? `<div>Attn: ${esc(p.attention)}</div>` : ''
  }${p.email ? `<div><a href="mailto:${esc(p.email)}">${esc(p.email)}</a></div>` : ''}${
    p.phone ? `<div>${esc(p.phone)}</div>` : ''
  }</td><td><table class="ref">${ref}</table></td></tr></table>`;
  const body = d.sections
    .map((s, i) => `<section><h2>${i + 1}. ${esc(s.title)}</h2>${s.html}</section>`)
    .join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(
    d.fileTitle,
  )}</title><style>${CSS}</style></head><body><div class="bar"><button type="button" class="go" data-print>Print / Save as PDF</button><button type="button" data-close>Close</button></div><div class="sheet"><table class="page"><thead><tr><td>${head}</td></tr></thead><tfoot><tr><td><div class="ftr">Confidential — for the addressee only.</div></td></tr></tfoot><tbody><tr><td><p class="issue">Issue Date: ${esc(
    d.issueDate,
  )}</p><h1>${esc(d.title)}</h1>${partyBox}${body}</td></tr></tbody></table></div></body></html>`;
}

/**
 * Open the document in a new tab and start printing (the dialog offers "Save as PDF"). The tab is opened
 * straight from the click so pop-up blockers allow it; it keeps a Print button for later.
 */
/** Open the print tab at once (inside the click, so pop-up blockers allow it) while the record loads. */
export function openPrintTab(): Window | null {
  const w = window.open('', '_blank');
  if (w) {
    w.document.open();
    w.document.write(
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Preparing…</title></head><body style="font-family:Arial,sans-serif;padding:24px;color:#555">Preparing the document…</body></html>',
    );
    w.document.close();
  }
  return w;
}

export function openPrint(d: PrintDoc, tab?: Window | null): boolean {
  const w = tab ?? window.open('', '_blank');
  if (!w) return false;
  w.document.open();
  w.document.write(renderDoc(d));
  w.document.close();
  const doPrint = () => {
    w.focus();
    w.print();
  };
  w.document.querySelector('[data-print]')?.addEventListener('click', doPrint);
  w.document.querySelector('[data-close]')?.addEventListener('click', () => w.close());
  const imgs = Array.from(w.document.images);
  let waiting = imgs.filter((i) => !i.complete).length;
  if (!waiting) window.setTimeout(doPrint, 250);
  else {
    const one = () => {
      waiting -= 1;
      if (waiting === 0) window.setTimeout(doPrint, 100);
    };
    imgs.forEach((i) => {
      if (!i.complete) {
        i.addEventListener('load', one, { once: true });
        i.addEventListener('error', one, { once: true });
      }
    });
  }
  return true;
}

/** The company block from GET /master/company (CompanyDto). */
export function companyBlock(
  c: Record<string, unknown> | undefined,
  fallbackName = 'Our company',
): CompanyBlock {
  const s = (k: string) => (typeof c?.[k] === 'string' ? (c[k] as string).trim() : '');
  const cityLine = [s('city'), s('state')].filter(Boolean).join(', ');
  return {
    name: s('legalName') || s('tradeName') || fallbackName,
    lines: [
      s('addressLine1'),
      s('addressLine2'),
      cityLine,
      s('phone'),
      s('email'),
      s('trn') ? `TRN ${s('trn')}` : '',
    ].filter(Boolean),
    logoUrl: s('logoUrl') || null,
  };
}
