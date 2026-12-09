import { Hash } from 'lucide-react';
import { AUTO_NUMBER_HINT } from '@/shared/utils/docNumber';

/** Where a document number would be typed: shows that it is assigned automatically on save. */
export function AutoNumberField({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <p className="text-body-s font-medium text-fg">{label}</p>
      <p
        className="mt-1.5 flex min-h-10 items-center gap-2 rounded-lg border border-dashed border-border-subtle bg-surface-muted px-3 text-body-s text-fg-muted"
        aria-label={`${label}: ${value ?? AUTO_NUMBER_HINT}`}
      >
        <Hash aria-hidden="true" className="size-4 shrink-0" />
        {value ?? AUTO_NUMBER_HINT}
      </p>
    </div>
  );
}
