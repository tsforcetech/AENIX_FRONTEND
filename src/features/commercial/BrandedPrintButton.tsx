import { useQuery } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Button } from '@/shared/ui/Button';
import { useToast } from '@/shared/ui/Toast';
import { companyBlock, openPrint, type CompanyBlock, type PrintDoc } from './branded-print';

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
 * "Print / PDF" in the company's proposal design (branded-print.ts). Opens the document in a new tab and
 * starts printing; choose "Save as PDF" in the print dialog for the file.
 */
export function BrandedPrintButton({
  build,
  label = 'Print / PDF',
}: {
  build: (company: CompanyBlock) => PrintDoc | undefined;
  label?: string;
}) {
  const company = useCompanyBlock();
  const toast = useToast();
  return (
    <Button
      variant="secondary"
      icon={<FileText aria-hidden="true" />}
      data-print-hide=""
      onClick={() => {
        const d = build(company);
        if (d && !openPrint(d))
          toast({
            title: 'The print page was blocked',
            body: 'Allow pop-ups for this site, then press Print / PDF again.',
          });
      }}
    >
      {label}
    </Button>
  );
}
