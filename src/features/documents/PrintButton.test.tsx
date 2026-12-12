import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { canPrintDocument, PrintButton } from './PrintButton';

let permissions: string[] = [];
vi.mock('@/shared/auth/session', () => ({
  useSession: () => ({
    status: 'authenticated',
    principal: {
      userId: 'u',
      displayName: 'U',
      email: 'u@example.test',
      role: 'r',
      actorType: 'staff',
      permissions,
      prototype: false,
    },
  }),
}));

const quickPrint = vi.fn();
vi.mock('./quick-print', async (orig) => ({
  ...(await orig<typeof import('./quick-print')>()),
  useQuickPrint: () => ({
    enabled: permissions.includes('documents.generate') && permissions.includes('documents.download'),
    busy: undefined,
    print: quickPrint,
    download: vi.fn(),
  }),
}));

const can = (granted: string[]) => (code: string) => granted.includes(code);

describe('canPrintDocument (print permission gating)', () => {
  it('needs documents.generate or documents.preview', () => {
    expect(canPrintDocument(can([]), 'QUOTATION')).toBe(false);
    expect(canPrintDocument(can(['documents.download']), 'QUOTATION')).toBe(false);
    expect(canPrintDocument(can(['documents.generate']), 'QUOTATION')).toBe(true);
    expect(canPrintDocument(can(['documents.preview']), 'SALES_INVOICE')).toBe(true);
  });

  it('financial documents also need documents.financial_report.print', () => {
    expect(canPrintDocument(can(['documents.generate']), 'JOURNAL_VOUCHER')).toBe(false);
    expect(canPrintDocument(can(['documents.generate']), 'contra_voucher')).toBe(false);
    expect(
      canPrintDocument(can(['documents.generate', 'documents.financial_report.print']), 'JOURNAL_VOUCHER'),
    ).toBe(true);
  });
});

describe('PrintButton', () => {
  it('is hidden without the print permission', () => {
    permissions = ['commercial.quotation.view'];
    render(
      <PrintButton variant="icon" documentTypeCode="QUOTATION" sourceResourceId="q1" sourceLabel="QT-1" />,
    );
    expect(screen.queryByRole('button', { name: 'Print QT-1' })).toBeNull();
  });

  it('shows a named icon button and keeps the click away from the row', async () => {
    permissions = ['documents.generate'];
    const onRow = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <table>
          <tbody>
            <tr onClick={onRow}>
              <td>
                <PrintButton
                  variant="icon"
                  documentTypeCode="QUOTATION"
                  sourceResourceId="q1"
                  sourceLabel="QT-1"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Print QT-1' }));
    expect(onRow).not.toHaveBeenCalled();
    // The dialog opens with the document and record already chosen.
    expect(screen.getByText('QT-1')).toBeInTheDocument();
    await userEvent.click(screen.getByText('QT-1'));
    expect(onRow).not.toHaveBeenCalled();
  });

  it('prints in one click when the user may generate and download', async () => {
    permissions = ['documents.generate', 'documents.download'];
    const onRow = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <div role="presentation" onClick={onRow}>
          <PrintButton variant="icon" documentTypeCode="QUOTATION" sourceResourceId="q1" sourceLabel="QT-1" />
        </div>
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Print QT-1' }));
    expect(quickPrint).toHaveBeenCalledWith({
      documentTypeCode: 'QUOTATION',
      sourceResourceId: 'q1',
      sourceLabel: 'QT-1',
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onRow).not.toHaveBeenCalled();
  });

  it('is hidden when there is no record id', () => {
    permissions = ['documents.generate'];
    render(<PrintButton documentTypeCode="POD" sourceResourceId="" sourceLabel="POD-1" />);
    expect(screen.queryByRole('button', { name: 'Print' })).toBeNull();
  });
});
