'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { describedBy } from '@/lib/aria-campo';

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: 'text' | 'email' | 'url' | 'tel';
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  hint?: string;
  error?: string;
  readOnly?: boolean;
  maxLength?: number;
  /** Se está guardando: se anuncia, pero se puede seguir escribiendo. */
  busy?: boolean;
  onBlur?: () => void;
  autoComplete?: string;
};

/** Campo sin contador, para lo que no se ve en la web o no tiene límite de diseño. */
export function TextField({ id, label, value, onChange, type = 'text', inputMode, hint, error, readOnly, maxLength = 300, busy, onBlur, autoComplete = 'off' }: Props) {
  const ids = describedBy(hint && `${id}-hint`, error && `${id}-error`);
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 text-base text-muted-foreground [overflow-wrap:anywhere]">
          {hint}
        </p>
      )}
      <Input
        id={id}
        type={type}
        inputMode={inputMode}
        value={value}
        maxLength={maxLength}
        readOnly={readOnly}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        aria-invalid={error ? true : undefined}
        aria-busy={busy || undefined}
        aria-describedby={ids}
        className="read-only:bg-muted"
      />
      {error && (
        <p id={`${id}-error`} className="font-medium text-err">
          {error}
        </p>
      )}
    </div>
  );
}
