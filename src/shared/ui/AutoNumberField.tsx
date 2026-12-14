import { Info } from 'lucide-react';
import { useId } from 'react';
import { AUTO_NUMBER_HINT } from '@/shared/utils/docNumber';

/** Shown where a document number would be typed. */
export const AUTO_NUMBER_SHORT = 'Generated when saved';

/**
 * Where a document number would be typed: a read-only field saying the number is assigned on save
 * (document numbers are never typed by hand). Label above, like every other field (UX-008-A).
 */
export function AutoNumberField({ label, value }: { label: string; value?: string }) {
  const id = useId();
  return (
    <div className="space-y-1.5" data-field="">
      <div className="flex min-h-5 items-center" data-field-label="">
        <span id={id} aria-hidden="true" className="text-body-s font-medium text-fg">
          {label}
        </span>
      </div>
      <p
        role="group"
        aria-label={`${label}: ${value ?? AUTO_NUMBER_SHORT}`}
        title={value ? undefined : AUTO_NUMBER_HINT}
        className="flex h-10 w-full items-center gap-2 rounded-lg border border-border-subtle bg-surface-muted px-3 text-body-s text-fg-muted"
      >
        <span className="min-w-0 flex-1 truncate">{value ?? AUTO_NUMBER_SHORT}</span>
        <Info aria-hidden="true" className="size-4 shrink-0" />
      </p>
    </div>
  );
}
