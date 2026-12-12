import { PrintButton, useCanPrint } from '@/features/documents/PrintButton';
import type { RowAction } from '@/shared/ui/RowActions';

/**
 * The row's one-click Print (UX-003 PrintButton, icon form) as a RowActions entry (UX-006), so Print sits
 * with Open and Edit in one cluster. Absent when the user cannot print this document type.
 */
export function usePrintRowAction<T>(
  documentTypeCode: string | ((row: T) => string | undefined),
  id: (row: T) => string,
  label: (row: T) => string,
) {
  const canPrint = useCanPrint();
  return (row: T): RowAction | false => {
    const code = typeof documentTypeCode === 'string' ? documentTypeCode : documentTypeCode(row);
    if (!code || !canPrint(code) || !id(row)) return false;
    return {
      kind: 'print',
      node: (
        <PrintButton
          variant="icon"
          documentTypeCode={code}
          sourceResourceId={id(row)}
          sourceLabel={label(row)}
        />
      ),
    };
  };
}
