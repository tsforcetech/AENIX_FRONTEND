import { useSyncExternalStore } from 'react';
import printLogo from '@/assets/aenix-logo-print.png';
import { api } from '@/shared/api/http';
import { formatDateTime } from '@/shared/utils/format';

/**
 * Same-page print (FE-INT-07-F). The app's main area is the print area: the print stylesheet in
 * styles.css hides the sidebar, top bar, buttons, menus and anything marked `data-print-hide`, and shows
 * the `data-print-only` company line rendered by <PrintHeader/>. The browser's print dialog also offers
 * "Save as PDF".
 */
interface PrintInfo {
  company?: string;
  printedAt?: string;
}

let info: PrintInfo = {};
const listeners = new Set<() => void>();
const set = (next: PrintInfo) => {
  info = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

let companyName: string | undefined;

/** Company line for the printout: the company profile when the user may read it; otherwise left out. */
async function loadCompany(canReadCompany: boolean): Promise<string | undefined> {
  if (companyName || !canReadCompany) return companyName;
  try {
    const c = await api.get<{ legalName?: string | null; tradeName?: string | null }>(
      '/api/v1/master/company',
    );
    companyName = c?.tradeName || c?.legalName || undefined;
  } catch {
    companyName = undefined;
  }
  return companyName;
}

/** Prints the current screen. */
export async function printPage(canReadCompany: boolean): Promise<void> {
  const company = await loadCompany(canReadCompany);
  set({ company, printedAt: formatDateTime(new Date().toISOString()) });
  // Let React paint the header line before the print dialog snapshots the page.
  await new Promise((r) => setTimeout(r, 0));
  window.print();
}

/** Print-only header line at the top of the main area (hidden on screen). */
export function PrintHeader() {
  const p = useSyncExternalStore(subscribe, () => info);
  return (
    <div data-print-only="" className="mb-4 border-b border-black pb-2 text-[12px]">
      <div className="flex items-end justify-between gap-4">
        <div className="flex items-end gap-3">
          <img src={printLogo} alt="Aenix" className="h-10 w-auto" />
          <strong>{p.company ?? ''}</strong>
        </div>
        <span>{p.printedAt ? `Printed ${p.printedAt}` : ''}</span>
      </div>
    </div>
  );
}
