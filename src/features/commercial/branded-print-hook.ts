import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { useToast } from '@/shared/ui/Toast';
import { Printer } from 'lucide-react';
import { createElement } from 'react';
import type { RowAction } from '@/shared/ui/RowActions';
import {
  companyBlock,
  openPrint,
  openPrintTab,
  quotationDoc,
  salesOrderDoc,
  type CompanyBlock,
  type PrintDoc,
} from './branded-print';
import { comPath, type Quotation } from './commercial-api';
import type { SalesOrder } from './so-api';

/** Company name, address and logo for the printout (GET /master/company; left plain without access). */
function useCompanyBlock(): CompanyBlock {
  const principal = useSession().principal;
  const allowed =
    !!principal && principal.actorType === 'staff' && hasPermission(principal, 'master.company.view');
  const q = useQuery({
    queryKey: ['master', 'company'],
    enabled: allowed,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: ({ signal }) => api.get<Record<string, unknown>>('/api/v1/master/company', { signal }),
  });
  return companyBlock(allowed ? q.data : undefined);
}

/**
 * "Print / PDF" in the company's proposal design (branded-print.ts): opens the document in a new tab and
 * starts printing; choose "Save as PDF" in the print dialog for the file. Pass the result to
 * usePrintExport({ primaryAction }) so it is the visible Print button.
 */
export function useBrandedPrint(build: (company: CompanyBlock) => PrintDoc | undefined) {
  const company = useCompanyBlock();
  const toast = useToast();
  return {
    label: 'Print / PDF',
    onClick: () => {
      const d = build(company);
      if (d && !openPrint(d))
        toast({
          title: 'The print page was blocked',
          body: 'Allow pop-ups for this site, then press Print / PDF again.',
        });
    },
  };
}

/**
 * The list row's Print icon on quotations and sales orders: the company-design printout of that record.
 * The tab opens inside the click; the full record (lines, proposal text) is then read with the same GET
 * the detail page uses and written into it.
 */
export function useBrandedRowPrint<T extends { id: string }>(
  kind: 'quotations' | 'sales-orders',
  number: (row: T) => string,
) {
  const company = useCompanyBlock();
  const toast = useToast();
  const principal = useSession().principal;
  const canQuote = !!principal && hasPermission(principal, 'commercial.quotation.view');
  return (row: T): RowAction => ({
    kind: 'print',
    label: `Print ${number(row)}`,
    icon: createElement(Printer, { 'aria-hidden': true }),
    onClick: () => {
      const tab = openPrintTab();
      if (!tab) {
        toast({
          title: 'The print page was blocked',
          body: 'Allow pop-ups for this site, then press Print again.',
        });
        return;
      }
      void (async () => {
        try {
          const doc =
            kind === 'quotations'
              ? quotationDoc(await api.get<Quotation>(comPath('quotations', row.id)), company)
              : await salesOrderWithQuote(row.id, company, canQuote);
          openPrint(doc, tab);
        } catch {
          tab.close();
          toast({
            title: `Could not prepare ${number(row)} for printing`,
            body: 'Try again from the record.',
          });
        }
      })();
    },
  });
}

/** A sales order printout with its source quotation's proposal, when that quotation can be read. */
async function salesOrderWithQuote(id: string, company: CompanyBlock, canQuote: boolean) {
  const so = await api.get<SalesOrder>(comPath('sales-orders', id));
  let quote: Quotation | undefined;
  if (so.quotationId && canQuote)
    quote = await api.get<Quotation>(comPath('quotations', so.quotationId)).catch(() => undefined);
  return salesOrderDoc(so, company, quote);
}
